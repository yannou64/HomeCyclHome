import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerBlocReserve,
    creerIntervention,
    creerPaiement,
    creerUtilisateur,
    creerZone,
    type OptionsIntervention,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';

// Passage en Réalisée par l'admin, sur PostgreSQL : validation du paiement
// reçu, écriture du paiement dans la transaction du statut, remplacement du
// paiement existant, marqueur d'écart et onglet À clôturer. Les valeurs
// préremplies (CA02, CA03), la date d'encaissement (CA07, CA08) et l'heure
// de début (CA09) sont testées en unitaire, avec une horloge simulée.

// Un jour de Paris passé : l'intervention a commencé, la date
// d'encaissement n'est pas future
const JOUR = '2026-11-02';

describe('US-02 Déclarer une intervention réalisée 2.0', () => {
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

    // Une intervention commencée le JOUR à 8h30, avec son bloc réservé.
    // Prix figé : 59 € (forfait par défaut des fabriques).
    async function avecBloc(options: OptionsIntervention = {}) {
        const zone = await creerZone(t.prisma);
        const i = await creerIntervention(t.prisma, {
            ...options,
            datePrevue: instantDuJour(JOUR, 510),
        });
        await creerBlocReserve(t.prisma, {
            technicienId: i.technicienId,
            zoneId: zone.id,
            interventionId: i.id,
            jour: JOUR,
            debut: 480,
        });
        return i;
    }

    // Un paiement valide, modifiable champ par champ
    const PAIEMENT = {
        montant: 59,
        mode: 'Carte bancaire',
        dateEncaissement: JOUR,
    };

    const declarer = (
        id: string,
        paiement: Record<string, unknown> | undefined,
        statutAttendu = 'Planifiee',
    ) =>
        request(serveur)
            .patch(`/api/admin/interventions/${id}/statut`)
            .set('Cookie', cookiesAdmin)
            .send({ statutAttendu, nouveauStatut: 'Realisee', paiement });

    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: {
                statut: true,
                date_cloture: true,
                paiement: {
                    select: {
                        id: true,
                        montant_total: true,
                        mode_paiement: true,
                        date_paiement: true,
                    },
                },
            },
        });

    // Appel réel de $transaction, pour l'envelopper dans un espion
    const transaction = (...args: unknown[]) =>
        (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
            ...args,
        );

    it('CA05 — un montant absent ou négatif est refusé [RG5]', async () => {
        const i = await avecBloc();
        const sansMontant = { mode: PAIEMENT.mode, dateEncaissement: JOUR };
        // Sans paiement du tout, sans montant, montant négatif
        for (const paiement of [
            undefined,
            sansMontant,
            { ...PAIEMENT, montant: -5 },
        ]) {
            await declarer(i.id, paiement).expect(400);
        }

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Planifiee');
        expect(apres.paiement).toBeNull();
    });

    it('CA06 — un mode de paiement absent ou inconnu est refusé [RG5]', async () => {
        const i = await avecBloc();
        const sansMode = { montant: PAIEMENT.montant, dateEncaissement: JOUR };
        for (const paiement of [sansMode, { ...PAIEMENT, mode: 'Bitcoin' }]) {
            await declarer(i.id, paiement).expect(400);
        }

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Planifiee');
        expect(apres.paiement).toBeNull();
    });

    it('CA11 — un montant à zéro ou différent du prix figé est accepté, et la fiche porte le marqueur d’écart [RG5]', async () => {
        const ecartDe = async (id: string) =>
            (
                (
                    await request(serveur)
                        .get(`/api/admin/interventions/${id}`)
                        .set('Cookie', cookiesAdmin)
                        .expect(200)
                ).body as { ecartMontant: boolean }
            ).ecartMontant;

        for (const montant of [0, 45.5]) {
            const i = await avecBloc();
            await declarer(i.id, { ...PAIEMENT, montant }).expect(200);
            expect(Number((await enBase(i.id)).paiement?.montant_total)).toBe(
                montant,
            );
            expect(await ecartDe(i.id)).toBe(true);
        }

        // Témoin : le prix figé exact ne porte pas de marqueur
        const exact = await avecBloc();
        await declarer(exact.id, PAIEMENT).expect(200);
        expect(await ecartDe(exact.id)).toBe(false);
    });

    it('CA12 — une intervention passée Réalisée n’a pas de date de clôture et entre dans À clôturer [—]', async () => {
        const i = await avecBloc();

        await declarer(i.id, PAIEMENT).expect(200);

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Realisee');
        expect(apres.date_cloture).toBeNull();
        const aCloturer = (
            (
                await request(serveur)
                    .get('/api/admin/interventions')
                    .query({ onglet: 'a-cloturer', page: 1 })
                    .set('Cookie', cookiesAdmin)
                    .expect(200)
            ).body as { data: { id: string }[] }
        ).data.map((x) => x.id);
        expect(aCloturer).toContain(i.id);
    });

    it('CA14 — le paiement est écrit en base avec son montant, son mode et sa date d’encaissement, dans la même transaction que le statut [RG11]', async () => {
        const i = await avecBloc();

        await declarer(i.id, {
            montant: 62.4,
            mode: 'Espèces',
            dateEncaissement: JOUR,
        }).expect(200);

        const paiement = (await enBase(i.id)).paiement;
        expect(Number(paiement?.montant_total)).toBe(62.4);
        expect(paiement?.mode_paiement).toBe('Espèces');
        // Le jour d'encaissement, à minuit heure de Paris
        expect(paiement?.date_paiement).toEqual(instantDuJour(JOUR, 0));

        // Même transaction : si le statut change juste avant l'écriture,
        // l'écriture conditionnelle échoue et aucun paiement n'est écrit
        const autre = await avecBloc();
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (...args: unknown[]) => {
                await t.prisma.intervention.update({
                    where: { id: autre.id },
                    data: { statut: 'EnConflit' },
                });
                return transaction(...args);
            });
        await declarer(autre.id, PAIEMENT).expect(409);
        espion.mockRestore();
        expect((await enBase(autre.id)).paiement).toBeNull();
    });

    it('CA15 — si une écriture échoue, ni le statut ni le paiement ne sont modifiés [RG11]', async () => {
        const i = await avecBloc();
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

        await declarer(i.id, PAIEMENT).expect(500);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Planifiee');
        expect(apres.paiement).toBeNull();
    });

    it('CA16 — une intervention qui a déjà un paiement le voit remplacé en redevenant Réalisée : jamais deux [RG5]', async () => {
        // Réalisée repassée En conflit (paiement litigieux), créneaux gardés
        const i = await avecBloc({ statut: 'EnConflit' });
        const ancien = await creerPaiement(t.prisma, i.id, {
            montant: 30,
            mode: 'Chèque',
        });

        await declarer(
            i.id,
            { montant: 59, mode: 'Virement', dateEncaissement: JOUR },
            'EnConflit',
        ).expect(200);

        const paiements = await t.prisma.paiement.findMany({
            where: { intervention_id: i.id },
        });
        expect(paiements).toHaveLength(1);
        // Le paiement existant est remplacé, pas doublé
        expect(paiements[0].id).toBe(ancien.id);
        expect(Number(paiements[0].montant_total)).toBe(59);
        expect(paiements[0].mode_paiement).toBe('Virement');
        expect((await enBase(i.id)).statut).toBe('Realisee');
    });
});
