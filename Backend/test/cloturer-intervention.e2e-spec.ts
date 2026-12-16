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
    type OptionsPaiement,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../src/features/intervention/repositories/interventions.repository.interface';

// Clôture d'une intervention par l'admin (bouton « Clôturer »), sur
// PostgreSQL : droits d'accès, date de clôture et trace, justification d'un
// écart, correction puis clôture en deux gestes (écart E1 du 15/12/2026),
// tout ou rien, écriture conditionnelle. Les refus et la date au jour de
// Paris sont testés en unitaire (cloturer-intervention.use-case.spec.ts).

// Paiement déclaré le 02/11/2026 par carte ; 59 € = le prix figé par défaut
// des fabriques (pas d'écart), 40 € = un écart
const PAYE = (montant: number): OptionsPaiement => ({
    montant,
    mode: 'Carte bancaire',
    date: instantDuJour('2026-11-02', 0),
});

// Une entrée de l'admin : « JJ/MM/AAAA HH:MM — Admin : … »
const ENTREE_ADMIN = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Admin : /;

describe('US-02 Clôturer une intervention 2.0', () => {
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

    // Une Réalisée non clôturée, payée de ce montant, avec un commentaire
    async function realiseePayee(montant = 59) {
        const i = await creerIntervention(t.prisma, {
            statut: 'Realisee',
            commentaireTechnicien: 'Texte existant',
        });
        await creerPaiement(t.prisma, i.id, PAYE(montant));
        return i;
    }

    // Le bouton « Clôturer », avec la justification saisie dans la fenêtre
    // en cas d'écart
    const cloturer = (
        id: string,
        justification?: string,
        cookies: string[] = cookiesAdmin,
    ) =>
        request(serveur)
            .post(`/api/admin/interventions/${id}/cloture`)
            .set('Cookie', cookies)
            .send({ justification });

    // Un « Enregistrer » du dialogue « Contrôler le paiement » : la
    // correction seule (US-01), un geste distinct de la clôture
    const corriger = (id: string, montant: number) =>
        request(serveur)
            .patch(`/api/admin/interventions/${id}/controle`)
            .set('Cookie', cookiesAdmin)
            .send({
                paiement: {
                    montant,
                    mode: 'Carte bancaire',
                    dateEncaissement: '2026-11-02',
                },
            });

    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: {
                statut: true,
                date_cloture: true,
                commentaire_technicien: true,
                paiement: { select: { montant_total: true } },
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
        await cloturer(i.id, undefined, []).expect(401);
        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            await cloturer(i.id, undefined, cookies).expect(403);
        }
        expect((await enBase(i.id)).date_cloture).toBeNull();
    });

    it('CA08 — la justification d’un écart est concaténée dans le commentaire partagé à la clôture [RG8]', async () => {
        const i = await realiseePayee(40);

        await cloturer(i.id, 'Remise accordée par le technicien').expect(204);

        const apres = await enBase(i.id);
        expect(apres.date_cloture).not.toBeNull();
        const [entree] = (apres.commentaire_technicien ?? '').split('\n');
        expect(entree).toContain(
            'Justification de l’écart : Remise accordée par le technicien',
        );
    });

    it('CA09 — un montant corrigé vers le prix figé puis enregistré : à la clôture, l’écart se calcule sur le montant enregistré et aucune justification n’est exigée [RG8]', async () => {
        // Payé 40 € pour un prix figé de 59 € : il y a un écart
        const i = await realiseePayee(40);

        // Premier geste : corrigé à 59 € et enregistré
        await corriger(i.id, 59).expect(200);
        // Second geste : clôturé sans justification
        await cloturer(i.id).expect(204);

        const apres = await enBase(i.id);
        expect(apres.date_cloture).not.toBeNull();
        const [entree] = (apres.commentaire_technicien ?? '').split('\n');
        expect(entree).toContain('Clôture');
        expect(entree).not.toContain('Justification');
    });

    it('CA14 — une correction du paiement enregistrée sans clic sur Clôturer laisse l’intervention non clôturée, dans À clôturer [RG9]', async () => {
        const i = await realiseePayee(40);

        await corriger(i.id, 45).expect(200);

        const apres = await enBase(i.id);
        expect(Number(apres.paiement?.montant_total)).toBe(45);
        expect(apres.date_cloture).toBeNull();
        expect(await idsOnglet('a-cloturer')).toEqual([i.id]);
    });

    it('CA15 — la clôture est concaténée en tête du commentaire partagé : date, heure, « Admin » et l’action [RG12]', async () => {
        const i = await realiseePayee();

        await cloturer(i.id).expect(204);

        const [entree, ...reste] = (
            (await enBase(i.id)).commentaire_technicien ?? ''
        ).split('\n');
        expect(entree).toMatch(ENTREE_ADMIN);
        expect(entree).toContain('Clôture');
        expect(reste).toEqual(['Texte existant']);
    });

    it('CA16 — une clôture avec justification : si une écriture échoue, rien n’est modifié, date de clôture et entrée du commentaire comprises [RG8, RG13]', async () => {
        const i = await realiseePayee(40);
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

        await cloturer(i.id, 'Remise accordée par le technicien').expect(500);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(apres.date_cloture).toBeNull();
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });

    it('CA17 — une intervention changée entre-temps refuse la clôture, et rien n’est modifié [RG13]', async () => {
        const repo = t.app.get<IInterventionsRepository>(INTERVENTIONS_REPO);

        // Deux changements entre la lecture et l'écriture du serveur : passée
        // En conflit, ou paiement corrigé (l'écart lu ne vaut plus). C'est
        // l'écriture conditionnelle qui doit refuser.
        const changements = [
            (id: string) =>
                t.prisma.intervention.update({
                    where: { id },
                    data: { statut: 'EnConflit' },
                }),
            (id: string) =>
                t.prisma.paiement.update({
                    where: { intervention_id: id },
                    data: { montant_total: 40 },
                }),
        ];
        for (const changer of changements) {
            const i = await realiseePayee();
            const lu = await repo.trouverEtatControle(i.id);
            await changer(i.id);
            const espion = jest
                .spyOn(repo, 'trouverEtatControle')
                .mockResolvedValueOnce(lu);

            const r = await cloturer(i.id).expect(409);
            espion.mockRestore();

            expect(r.body).toMatchObject({ code: 'INTERVENTION_MODIFIEE' });
            const apres = await enBase(i.id);
            expect(apres.date_cloture).toBeNull();
            expect(apres.commentaire_technicien).toBe('Texte existant');
        }
    });
});
