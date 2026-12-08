import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerBlocReserve,
    creerCreneau,
    creerIntervention,
    creerPaiement,
    creerUtilisateur,
    creerZone,
    type OptionsIntervention,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';

// Annulation d'une intervention par l'admin, sur PostgreSQL : statut,
// libération du bloc (déplacement partagé compris), paiement conservé, trace,
// écriture conditionnelle et tout ou rien. Le motif obligatoire (CA01) et les
// cas acceptés (CA04, CA05) sont testés sur le use case ; la confirmation et
// le renoncement (CA02, CA03) se vérifient à l'écran.

// Un jour de Paris passé : les créneaux du bloc sont déjà passés (RG8)
const JOUR = '2026-11-02';
const le = (minutes: number) => instantDuJour(JOUR, minutes);

describe("US-03 Annuler une intervention par l'admin 2.0", () => {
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

    // Une intervention et son bloc réservé le JOUR : déplacement 8h00,
    // réservés 8h30 et 9h00, déplacement 9h30
    async function avecBloc(options: OptionsIntervention = {}) {
        const zone = await creerZone(t.prisma);
        const i = await creerIntervention(t.prisma, {
            ...options,
            datePrevue: le(510),
        });
        const bloc = await creerBlocReserve(t.prisma, {
            technicienId: i.technicienId,
            zoneId: zone.id,
            interventionId: i.id,
            jour: JOUR,
            debut: 480,
        });
        return { ...i, zoneId: zone.id, bloc };
    }

    const annuler = (
        id: string,
        statutAttendu: string,
        motif = 'Client injoignable',
    ) =>
        request(serveur)
            .patch(`/api/admin/interventions/${id}/statut`)
            .set('Cookie', cookiesAdmin)
            .send({ statutAttendu, nouveauStatut: 'Annulee', motif });

    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: {
                statut: true,
                commentaire_technicien: true,
                paiement: { select: { id: true, montant_total: true } },
            },
        });

    const creneau = (id: string) =>
        t.prisma.creneau.findUniqueOrThrow({
            where: { id },
            select: { statut: true, intervention_id: true },
        });

    const LIBRE = { statut: 'Libre', intervention_id: null };

    // Appel réel de $transaction, pour l'envelopper dans un espion
    const transaction = (...args: unknown[]) =>
        (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
            ...args,
        );

    it('CA06 — une annulation confirmée passe l’intervention Annulée et la retire de la liste du technicien [—]', async () => {
        const i = await avecBloc();
        // La liste de l'admin, celle d'un technicien un jour donné (écart E5)
        const liste = async () =>
            (
                (
                    await request(serveur)
                        .get(
                            `/api/admin/planning/techniciens/${i.technicienId}/interventions`,
                        )
                        .query({ date: JOUR })
                        .set('Cookie', cookiesAdmin)
                        .expect(200)
                ).body as { id: string }[]
            ).map((x) => x.id);
        expect(await liste()).toContain(i.id);

        await annuler(i.id, 'Planifiee').expect(200);

        expect((await enBase(i.id)).statut).toBe('Annulee');
        expect(await liste()).not.toContain(i.id);
    });

    it('CA07 — les créneaux du bloc, intervention et déplacements, redeviennent Libres, y compris ceux déjà passés [RG8]', async () => {
        // Le bloc entier est le JOUR, déjà passé
        const i = await avecBloc();

        await annuler(i.id, 'Planifiee').expect(200);

        for (const id of i.bloc) {
            expect(await creneau(id)).toEqual(LIBRE);
        }
    });

    it('CA08 — un déplacement partagé avec une intervention voisine encore valide reste Déplacement [RG8]', async () => {
        const i = await avecBloc();
        // Voisine : elle réutilise le déplacement de 9h30 — réservée 10h00
        // et 10h30, retour 11h00
        const voisine = await creerIntervention(t.prisma, {
            technicienId: i.technicienId,
        });
        const voisins: string[] = [];
        for (const [m, statut] of [
            [600, 'InterventionReservee'],
            [630, 'InterventionReservee'],
            [660, 'Deplacement'],
        ] as const) {
            const cr = await creerCreneau(t.prisma, {
                technicienId: i.technicienId,
                zoneId: i.zoneId,
                dateDebut: le(m),
                statut,
                interventionId:
                    statut === 'InterventionReservee' ? voisine.id : undefined,
            });
            voisins.push(cr.id);
        }
        const [depart, , , partage] = i.bloc;

        await annuler(i.id, 'Planifiee').expect(200);

        // Le déplacement partagé reste ; le départ (8h00) est libéré
        expect((await creneau(partage)).statut).toBe('Deplacement');
        expect(await creneau(depart)).toEqual(LIBRE);
        // La voisine n'est pas touchée
        expect(await creneau(voisins[0])).toEqual({
            statut: 'InterventionReservee',
            intervention_id: voisine.id,
        });
        expect((await creneau(voisins[2])).statut).toBe('Deplacement');
    });

    it('CA09 — une En conflit sans créneau est annulée sans toucher aucun créneau [RG8]', async () => {
        // Le technicien a d'autres créneaux ce jour-là : un Libre, et le bloc
        // d'une autre intervention
        const autre = await avecBloc();
        const libre = await creerCreneau(t.prisma, {
            technicienId: autre.technicienId,
            zoneId: autre.zoneId,
            dateDebut: le(720),
        });
        const i = await creerIntervention(t.prisma, {
            statut: 'EnConflit',
            technicienId: autre.technicienId,
            datePrevue: le(510),
        });
        const avant = await Promise.all([...autre.bloc, libre.id].map(creneau));

        await annuler(i.id, 'EnConflit').expect(200);

        expect((await enBase(i.id)).statut).toBe('Annulee');
        expect(
            await Promise.all([...autre.bloc, libre.id].map(creneau)),
        ).toEqual(avant);
    });

    it('CA10 — le paiement d’une intervention annulée est conservé [—]', async () => {
        // Une Réalisée repassée En conflit (paiement litigieux), puis annulée
        const i = await avecBloc({ statut: 'EnConflit' });
        const paiement = await creerPaiement(t.prisma, i.id, { montant: 45 });

        await annuler(i.id, 'EnConflit').expect(200);

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Annulee');
        expect(apres.paiement?.id).toBe(paiement.id);
        expect(Number(apres.paiement?.montant_total)).toBe(45);
    });

    it('CA11 — l’annulation est tracée dans le commentaire partagé : auteur, date, transition et motif [RG10]', async () => {
        const i = await avecBloc({ commentaireTechnicien: 'Texte existant' });

        await annuler(i.id, 'Planifiee', 'Client parti à l’étranger').expect(
            200,
        );

        const [trace, ...reste] = (
            (await enBase(i.id)).commentaire_technicien ?? ''
        ).split('\n');
        expect(trace).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Admin : /);
        expect(trace).toContain('de Planifiée vers Annulée');
        expect(trace).toContain('Client parti à l’étranger');
        expect(reste.join('\n')).toBe('Texte existant');
    });

    it('CA13 — une annulation dont le statut a changé entre-temps est refusée, et rien n’est modifié [RG11]', async () => {
        const i = await avecBloc();
        // Juste avant la transaction, l'intervention passe En conflit
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (...args: unknown[]) => {
                await t.prisma.intervention.update({
                    where: { id: i.id },
                    data: { statut: 'EnConflit' },
                });
                return transaction(...args);
            });

        await annuler(i.id, 'Planifiee').expect(409);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('EnConflit');
        expect(apres.commentaire_technicien).toBeNull();
        expect(await creneau(i.bloc[1])).toEqual({
            statut: 'InterventionReservee',
            intervention_id: i.id,
        });
    });

    it('CA14 — si une écriture échoue, rien n’est modifié : statut, créneaux et commentaire sont tout ou rien [RG11]', async () => {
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

        await annuler(i.id, 'Planifiee').expect(500);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Planifiee');
        expect(apres.commentaire_technicien).toBeNull();
        expect(await creneau(i.bloc[1])).toEqual({
            statut: 'InterventionReservee',
            intervention_id: i.id,
        });
        expect((await creneau(i.bloc[0])).statut).toBe('Deplacement');
    });

    it('CA15 — un créneau d’intervention libéré perd son lien vers l’intervention dans la même écriture [RG8]', async () => {
        const i = await avecBloc();
        const reserves = [i.bloc[1], i.bloc[2]];
        for (const id of reserves) {
            expect((await creneau(id)).intervention_id).toBe(i.id);
        }

        await annuler(i.id, 'Planifiee').expect(200);

        for (const id of reserves) {
            expect(await creneau(id)).toEqual(LIBRE);
        }
        // Plus aucun créneau ne référence l'intervention
        expect(
            await t.prisma.creneau.count({ where: { intervention_id: i.id } }),
        ).toBe(0);
    });
});
