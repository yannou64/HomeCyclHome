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
    creerUtilisateur,
    creerZone,
    type UtilisateurDeTest,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import type { StatutIntervention } from '../src/generated/prisma/enums';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
} from '../src/shared/domain/jour-travail';

// Annulation par le client, sur PostgreSQL : droits d'accès, transaction,
// libération du bloc, écriture conditionnelle. Les règles d'annulabilité
// (RG5) sont testées en unitaire : annuler-intervention.use-case.spec.ts.

describe('US-03 Annuler une intervention 2.0', () => {
    let t: ApplicationDeTest;
    let serveur: Server;

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
    });

    afterAll(async () => {
        await t.app.close();
    });

    // Le lendemain, en minutes d'horloge à Paris : 480 = 8h00
    const demain = () => ajouterJours(aujourdHui(), 1);
    const le = (minutes: number) => instantDuJour(demain(), minutes);

    type Cas = {
        client: UtilisateurDeTest;
        cookies: string[];
        interventionId: string;
        technicienId: string;
        zoneId: string;
        bloc: string[]; // déplacement 8h00, 8h30, 9h00, déplacement 9h30
    };

    // Un client connecté et son intervention de demain 8h30–9h30, avec son
    // bloc réservé (sauf `sansCreneau`)
    async function preparer(
        statut: StatutIntervention = 'Planifiee',
        sansCreneau = false,
    ): Promise<Cas> {
        const client = await creerUtilisateur(t.prisma, 'client');
        const cookies = await seConnecter(t.app, client);
        const zone = await creerZone(t.prisma);
        const i = await creerIntervention(t.prisma, {
            clientId: client.id,
            statut,
            datePrevue: le(510),
        });
        const bloc = sansCreneau
            ? []
            : await creerBlocReserve(t.prisma, {
                  technicienId: i.technicienId,
                  zoneId: zone.id,
                  interventionId: i.id,
                  jour: demain(),
                  debut: 480,
              });
        return {
            client,
            cookies,
            interventionId: i.id,
            technicienId: i.technicienId,
            zoneId: zone.id,
            bloc,
        };
    }

    const annuler = (cookies: string[], id: string) =>
        request(serveur)
            .patch(`/api/interventions/${id}/annuler`)
            .set('Cookie', cookies);

    const creneau = (id: string) =>
        t.prisma.creneau.findUniqueOrThrow({
            where: { id },
            select: { statut: true, intervention_id: true },
        });
    const intervention = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: { statut: true, commentaire_technicien: true },
        });

    it('CA01 — un visiteur non connecté qui demande une annulation est refusé [RG1]', async () => {
        const c = await preparer();

        await request(serveur)
            .patch(`/api/interventions/${c.interventionId}/annuler`)
            .expect(401);

        expect((await intervention(c.interventionId)).statut).toBe('Planifiee');
    });

    it('CA02 — l’annulation de l’intervention d’un autre client est refusée ; une intervention inexistante renvoie « introuvable » [RG1]', async () => {
        const c = await preparer();
        const autre = await creerUtilisateur(t.prisma, 'client');
        const cookiesAutre = await seConnecter(t.app, autre);

        await annuler(cookiesAutre, c.interventionId).expect(403);
        await annuler(
            cookiesAutre,
            '00000000-0000-4000-8000-000000000000',
        ).expect(404);

        expect((await intervention(c.interventionId)).statut).toBe('Planifiee');
    });

    it('CA08 — une annulation confirmée fait passer l’intervention Annulée [RG7]', async () => {
        const c = await preparer();

        const reponse = await annuler(c.cookies, c.interventionId).expect(200);

        expect(reponse.body).toEqual({
            id: c.interventionId,
            statut: 'Annulee',
        });
        expect((await intervention(c.interventionId)).statut).toBe('Annulee');
    });

    it('CA09 — les créneaux du bloc d’une intervention Planifiée annulée, intervention et déplacements, redeviennent Libres [RG7]', async () => {
        const c = await preparer();

        await annuler(c.cookies, c.interventionId).expect(200);

        for (const id of c.bloc) {
            expect((await creneau(id)).statut).toBe('Libre');
        }
    });

    it('CA10 — un déplacement partagé avec une intervention voisine encore valide reste Déplacement [RG7]', async () => {
        const c = await preparer();
        // Voisine : elle réutilise le déplacement de 9h30 (RG10 de
        // « Réserver ») — réservée 10h00 et 10h30, retour 11h00
        const voisine = await creerIntervention(t.prisma, {
            technicienId: c.technicienId,
        });
        const voisins: string[] = [];
        for (const [m, statut] of [
            [600, 'InterventionReservee'],
            [630, 'InterventionReservee'],
            [660, 'Deplacement'],
        ] as const) {
            const cr = await creerCreneau(t.prisma, {
                technicienId: c.technicienId,
                zoneId: c.zoneId,
                dateDebut: le(m),
                statut,
                interventionId:
                    statut === 'InterventionReservee' ? voisine.id : undefined,
            });
            voisins.push(cr.id);
        }
        const [depart, , , partage] = c.bloc;

        await annuler(c.cookies, c.interventionId).expect(200);

        // Le déplacement partagé reste ; le départ (8h00) est libéré
        expect((await creneau(partage)).statut).toBe('Deplacement');
        expect((await creneau(depart)).statut).toBe('Libre');
        // La voisine n'est pas touchée
        expect(await creneau(voisins[0])).toEqual({
            statut: 'InterventionReservee',
            intervention_id: voisine.id,
        });
        expect((await creneau(voisins[2])).statut).toBe('Deplacement');
    });

    it('CA11 — une intervention En conflit sans créneau passe Annulée sans rien libérer ; avec créneaux, ils redeviennent Libres [RG7]', async () => {
        // Sans créneau (planning libéré) : rien à libérer
        const sans = await preparer('EnConflit', true);
        const autreCreneau = await creerCreneau(t.prisma, {
            technicienId: sans.technicienId,
            zoneId: sans.zoneId,
            dateDebut: le(540),
            statut: 'Deplacement',
        });

        await annuler(sans.cookies, sans.interventionId).expect(200);

        expect((await intervention(sans.interventionId)).statut).toBe(
            'Annulee',
        );
        expect((await creneau(autreCreneau.id)).statut).toBe('Deplacement');

        // Avec créneaux (problème signalé, créneaux conservés) : libérés
        const avec = await preparer('EnConflit');

        await annuler(avec.cookies, avec.interventionId).expect(200);

        for (const id of avec.bloc) {
            expect((await creneau(id)).statut).toBe('Libre');
        }
    });

    it('CA12 — une annulation est écrite « annulée par le client », avec la date, dans le commentaire partagé [RG8]', async () => {
        const c = await preparer();

        await annuler(c.cookies, c.interventionId).expect(200);

        expect(
            (await intervention(c.interventionId)).commentaire_technicien,
        ).toMatch(
            /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Système : .*annulée par le client/,
        );
    });

    it('CA15 — une intervention qui change de statut pendant l’annulation n’est pas annulée : l’écriture exige le statut inchangé [RG7]', async () => {
        const c = await preparer();
        // Juste avant la transaction, le technicien la déclare réalisée
        const transaction = (...args: unknown[]) =>
            (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
                ...args,
            );
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (...args: unknown[]) => {
                await t.prisma.intervention.update({
                    where: { id: c.interventionId },
                    data: { statut: 'Realisee' },
                });
                return transaction(...args);
            });

        await annuler(c.cookies, c.interventionId).expect(409);
        espion.mockRestore();

        const apres = await intervention(c.interventionId);
        expect(apres.statut).toBe('Realisee');
        expect(apres.commentaire_technicien).toBeNull();
        expect((await creneau(c.bloc[1])).statut).toBe('InterventionReservee');
    });

    it('CA16 — si une écriture échoue, rien n’est modifié : statut, créneaux et commentaire sont tout ou rien [RG7]', async () => {
        const c = await preparer();
        // Panne provoquée à la toute fin de la transaction : toutes ses
        // écritures ont eu lieu, puis l'exception les annule
        const transaction = (...args: unknown[]) =>
            (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
                ...args,
            );
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (fn: unknown) =>
                transaction(async (tx: unknown) => {
                    await (fn as (tx: unknown) => Promise<unknown>)(tx);
                    throw new Error('Panne simulée');
                }),
            );

        await annuler(c.cookies, c.interventionId).expect(500);
        espion.mockRestore();

        const apres = await intervention(c.interventionId);
        expect(apres.statut).toBe('Planifiee');
        expect(apres.commentaire_technicien).toBeNull();
        expect(await creneau(c.bloc[1])).toEqual({
            statut: 'InterventionReservee',
            intervention_id: c.interventionId,
        });
        expect((await creneau(c.bloc[0])).statut).toBe('Deplacement');
    });

    it('CA17 — un créneau d’intervention libéré par l’annulation perd son lien vers l’intervention dans la même écriture [RG7]', async () => {
        const c = await preparer();
        const reserves = [c.bloc[1], c.bloc[2]];
        for (const id of reserves) {
            expect((await creneau(id)).intervention_id).toBe(c.interventionId);
        }

        await annuler(c.cookies, c.interventionId).expect(200);

        for (const id of c.bloc) {
            expect(await creneau(id)).toEqual({
                statut: 'Libre',
                intervention_id: null,
            });
        }
    });
});
