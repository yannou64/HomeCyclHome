import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerIntervention,
    creerPaiement,
    creerUtilisateur,
    type OptionsIntervention,
    type OptionsPaiement,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../src/features/intervention/repositories/interventions.repository.interface';

// Correction du paiement par l'admin, sur PostgreSQL : droits d'accès,
// validations du DTO, remplacement du paiement, trace dans le commentaire
// partagé, écriture conditionnelle et tout ou rien. Les refus et la date
// au jour de Paris sont testés en unitaire
// (controler-paiement-intervention.use-case.spec.ts).

// Paiement déclaré : 40 € en espèces le 02/11/2026, pour un prix figé de 59 €
// (prix par défaut du forfait des fabriques) : il y a un écart
const DECLARE: OptionsPaiement = {
    montant: 40,
    mode: 'Espèces',
    date: instantDuJour('2026-11-02', 0),
};

// Une entrée de l'admin : « JJ/MM/AAAA HH:MM — Admin : … »
const ENTREE_ADMIN = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Admin : /;

describe('US-01 Contrôler et corriger le paiement 2.0', () => {
    let t: ApplicationDeTest;
    let serveur: Server;
    let cookiesAdmin: string[];

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        cookiesAdmin = await seConnecter(
            t.app,
            await creerUtilisateur(t.prisma, 'admin'),
        );
    });

    afterAll(async () => {
        await t.app.close();
    });

    // Une Réalisée non clôturée et son paiement déclaré
    async function realiseePayee(options: OptionsIntervention = {}) {
        const i = await creerIntervention(t.prisma, {
            statut: 'Realisee',
            ...options,
        });
        await creerPaiement(t.prisma, i.id, DECLARE);
        return i;
    }

    // Le corps d'une correction, par défaut 45 € en espèces le 02/11/2026
    const corps = (p: Record<string, unknown> = {}) => ({
        paiement: {
            montant: 45,
            mode: 'Espèces',
            dateEncaissement: '2026-11-02',
            ...p,
        },
    });

    const corriger = (
        id: string,
        body: object = corps(),
        cookies: string[] = cookiesAdmin,
    ) =>
        request(serveur)
            .patch(`/api/admin/interventions/${id}/controle`)
            .set('Cookie', cookies)
            .send(body);

    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: {
                statut: true,
                date_cloture: true,
                commentaire_technicien: true,
                paiement: {
                    select: {
                        montant_total: true,
                        mode_paiement: true,
                        date_paiement: true,
                    },
                },
            },
        });

    // Les ids d'un onglet de la supervision
    const idsOnglet = async (onglet: string) =>
        (
            (
                await request(serveur)
                    .get('/api/admin/interventions')
                    .query({ onglet, page: 1 })
                    .set('Cookie', cookiesAdmin)
                    .expect(200)
            ).body as { data: { id: string }[] }
        ).data.map((i) => i.id);

    // Appel réel de $transaction, pour l'envelopper dans un espion
    const transaction = (...args: unknown[]) =>
        (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
            ...args,
        );

    it('CA01 — un utilisateur sans le rôle admin est refusé [RG1]', async () => {
        const i = await realiseePayee();

        // Sans session : 401 ; avec une session sans le rôle admin : 403
        await corriger(i.id, corps(), []).expect(401);
        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            await corriger(i.id, corps(), cookies).expect(403);
        }
        // Rien n'a changé
        expect(Number((await enBase(i.id)).paiement?.montant_total)).toBe(40);
    });

    it('CA07 — un montant absent ou négatif est refusé [RG4]', async () => {
        const i = await realiseePayee();

        for (const montant of [undefined, -1]) {
            await corriger(i.id, corps({ montant })).expect(400);
        }
        expect(Number((await enBase(i.id)).paiement?.montant_total)).toBe(40);
    });

    it('CA08 — un mode absent ou inconnu est refusé [RG4]', async () => {
        const i = await realiseePayee();

        for (const mode of [undefined, 'Bitcoin']) {
            await corriger(i.id, corps({ mode })).expect(400);
        }
        expect((await enBase(i.id)).paiement?.mode_paiement).toBe('Espèces');
    });

    it('CA12 — une correction valide remplace le paiement : l’intervention n’en a jamais deux [RG4]', async () => {
        const i = await realiseePayee();

        await corriger(
            i.id,
            corps({
                montant: 45,
                mode: 'Chèque',
                dateEncaissement: '2026-11-03',
            }),
        ).expect(200);

        const paiements = await t.prisma.paiement.findMany({
            where: { intervention_id: i.id },
        });
        expect(paiements).toHaveLength(1);
        expect(Number(paiements[0].montant_total)).toBe(45);
        expect(paiements[0].mode_paiement).toBe('Chèque');
        expect(paiements[0].date_paiement).toEqual(
            instantDuJour('2026-11-03', 0),
        );
    });

    it('CA13 — un montant corrigé vers le prix figé fait disparaître le marqueur d’écart au rechargement de la fiche [—]', async () => {
        const i = await realiseePayee();
        // Le marqueur d'écart de la fiche rechargée
        const ecart = async () =>
            (
                (
                    await request(serveur)
                        .get(`/api/admin/interventions/${i.id}`)
                        .set('Cookie', cookiesAdmin)
                        .expect(200)
                ).body as { ecartMontant: boolean }
            ).ecartMontant;
        expect(await ecart()).toBe(true);

        await corriger(i.id, corps({ montant: 59 })).expect(200);

        expect(await ecart()).toBe(false);
    });

    it('CA14 — après une correction, l’intervention reste Réalisée et dans À clôturer [—]', async () => {
        const i = await realiseePayee();

        await corriger(i.id).expect(200);

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Realisee');
        expect(apres.date_cloture).toBeNull();
        expect(await idsOnglet('a-cloturer')).toEqual([i.id]);
    });

    it('CA15 — la correction est concaténée en tête du commentaire partagé, avec l’ancienne et la nouvelle valeur de chaque champ modifié [RG6]', async () => {
        const i = await realiseePayee({
            commentaireTechnicien: 'Texte existant',
        });

        // Montant et mode changent ; la date reste la même
        await corriger(i.id, corps({ montant: 45, mode: 'Chèque' })).expect(
            200,
        );

        const [entree, ...reste] = (
            (await enBase(i.id)).commentaire_technicien ?? ''
        ).split('\n');
        expect(entree).toMatch(ENTREE_ADMIN);
        expect(entree).toContain('Montant : 40 € → 45 €');
        expect(entree).toContain('Mode : Espèces → Chèque');
        // Un champ inchangé n'est pas tracé
        expect(entree).not.toContain('Date d’encaissement');
        // Le texte déjà écrit est conservé, sous l'entrée
        expect(reste).toEqual(['Texte existant']);
    });

    it('CA17 — une intervention changée entre-temps refuse la correction, et rien n’est modifié [RG13]', async () => {
        const repo = t.app.get<IInterventionsRepository>(INTERVENTIONS_REPO);
        const i = await realiseePayee({
            commentaireTechnicien: 'Texte existant',
        });

        // Le serveur a lu le paiement de 40 € ; avant son écriture, un autre
        // admin l'a déjà corrigé à 50 €. C'est l'écriture conditionnelle
        // qui doit refuser.
        const lu = await repo.trouverEtatControle(i.id);
        await t.prisma.paiement.update({
            where: { intervention_id: i.id },
            data: { montant_total: 50 },
        });
        const espion = jest
            .spyOn(repo, 'trouverEtatControle')
            .mockResolvedValueOnce(lu);

        const r = await corriger(i.id).expect(409);
        espion.mockRestore();

        expect(r.body).toMatchObject({ code: 'INTERVENTION_MODIFIEE' });
        const apres = await enBase(i.id);
        expect(Number(apres.paiement?.montant_total)).toBe(50);
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });

    it('CA18 — si une écriture échoue, rien n’est modifié : paiement et commentaire sont tout ou rien [RG13]', async () => {
        const i = await realiseePayee({
            commentaireTechnicien: 'Texte existant',
        });
        // Panne provoquée à la toute fin de la transaction : toutes ses
        // écritures ont eu lieu, puis l'exception les annule
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (fn: unknown) =>
                transaction(async (tx: unknown) => {
                    await (fn as (tx: unknown) => Promise<unknown>)(tx);
                    throw new Error('Panne simulée');
                }),
            );

        await corriger(i.id).expect(500);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(Number(apres.paiement?.montant_total)).toBe(40);
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });
});
