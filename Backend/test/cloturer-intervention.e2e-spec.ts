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

// Clôture d'une intervention par l'admin, sur PostgreSQL : droits d'accès,
// date de clôture et trace, justification d'un écart, case non cochée,
// tout ou rien avec une correction du même « Enregistrer », écriture
// conditionnelle. Les refus et la date au jour de Paris sont testés en
// unitaire (controler-paiement-intervention.use-case.spec.ts).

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

    // Un « Enregistrer » : le paiement tel qu'affiché (montant à choisir),
    // la case et la justification
    const enregistrer = (
        id: string,
        e: { montant?: number; cloturer: boolean; justification?: string },
        cookies: string[] = cookiesAdmin,
    ) =>
        request(serveur)
            .patch(`/api/admin/interventions/${id}/controle`)
            .set('Cookie', cookies)
            .send({
                paiement: {
                    montant: e.montant ?? 59,
                    mode: 'Carte bancaire',
                    dateEncaissement: '2026-11-02',
                },
                cloturer: e.cloturer,
                justification: e.justification,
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
        await enregistrer(i.id, { cloturer: true }, []).expect(401);
        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            await enregistrer(i.id, { cloturer: true }, cookies).expect(403);
        }
        expect((await enBase(i.id)).date_cloture).toBeNull();
    });

    it('CA08 — la justification d’un écart est concaténée dans le commentaire partagé à la clôture [RG8]', async () => {
        const i = await realiseePayee(40);

        await enregistrer(i.id, {
            montant: 40,
            cloturer: true,
            justification: 'Remise accordée par le technicien',
        }).expect(200);

        const apres = await enBase(i.id);
        expect(apres.date_cloture).not.toBeNull();
        const [entree] = (apres.commentaire_technicien ?? '').split('\n');
        expect(entree).toContain(
            'Justification de l’écart : Remise accordée par le technicien',
        );
    });

    it('CA14 — la case non cochée, l’intervention reste non clôturée, dans À clôturer [RG9]', async () => {
        const i = await realiseePayee();

        await enregistrer(i.id, { cloturer: false }).expect(200);

        const apres = await enBase(i.id);
        expect(apres.date_cloture).toBeNull();
        expect(apres.commentaire_technicien).toBe('Texte existant');
        expect(await idsOnglet('a-cloturer')).toEqual([i.id]);
    });

    it('CA15 — la clôture est concaténée en tête du commentaire partagé : date, heure, « Admin » et l’action [RG12]', async () => {
        const i = await realiseePayee();

        await enregistrer(i.id, { cloturer: true }).expect(200);

        const [entree, ...reste] = (
            (await enBase(i.id)).commentaire_technicien ?? ''
        ).split('\n');
        expect(entree).toMatch(ENTREE_ADMIN);
        expect(entree).toContain('Clôture');
        expect(reste).toEqual(['Texte existant']);
    });

    it('CA16 — une correction et une clôture du même Enregistrer : si une écriture échoue, ni l’une ni l’autre ne s’applique [RG8, RG13]', async () => {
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

        // Corrigé à 59 € (le prix figé) et clôturé d'un seul geste
        await enregistrer(i.id, { montant: 59, cloturer: true }).expect(500);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(Number(apres.paiement?.montant_total)).toBe(40);
        expect(apres.date_cloture).toBeNull();
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });

    it('CA17 — une intervention changée entre-temps refuse la clôture, et rien n’est modifié [RG13]', async () => {
        const repo = t.app.get<IInterventionsRepository>(INTERVENTIONS_REPO);
        const i = await realiseePayee();

        // Le serveur a lu une Réalisée ; avant son écriture, elle est passée
        // En conflit. C'est l'écriture conditionnelle qui doit refuser.
        const lu = await repo.trouverEtatControle(i.id);
        await t.prisma.intervention.update({
            where: { id: i.id },
            data: { statut: 'EnConflit' },
        });
        const espion = jest
            .spyOn(repo, 'trouverEtatControle')
            .mockResolvedValueOnce(lu);

        const r = await enregistrer(i.id, { cloturer: true }).expect(409);
        espion.mockRestore();

        expect(r.body).toMatchObject({ code: 'INTERVENTION_MODIFIEE' });
        const apres = await enBase(i.id);
        expect(apres.date_cloture).toBeNull();
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });
});
