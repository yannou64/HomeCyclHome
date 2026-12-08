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
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
} from '../src/shared/domain/jour-travail';

// Écran de libération d'un technicien (séquence de l'US-01) :
// - GET  …/calendrier          : ouverture (technicien, date du jour) ;
// - POST …/liberation/apercu   : validation de la plage, sans écriture.
// Les critères qui dépendent de l'heure (CA04, CA08) ou de plusieurs valeurs
// (CA09 à CA13) sont testés en unitaire. CA06 est vérifié à l'écran.
describe('US-01 Définir la plage à libérer 2.0', () => {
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

    const routeTechnicien = (technicienId: string) =>
        `/api/admin/planning/techniciens/${technicienId}`;
    const routeApercu = (technicienId: string) =>
        `${routeTechnicien(technicienId)}/liberation/apercu`;

    // Un jour toujours dans le futur, quelle que soit l'heure du test
    const JOUR = ajouterJours(aujourdHui(), 2);

    /** Un admin connecté, un technicien et une zone. */
    async function preparer() {
        const admin = await creerUtilisateur(t.prisma, 'admin');
        const technicien = await creerUtilisateur(t.prisma, 'technicien');
        const zone = await creerZone(t.prisma);
        return {
            cookies: await seConnecter(t.app, admin),
            technicienId: technicien.id,
            zoneId: zone.id,
        };
    }

    /** Une plage valide, 13h00–17h00 du jour, à surcharger. */
    function corpsValide(surcharge: Record<string, unknown> = {}) {
        return {
            dateDebut: JOUR,
            heureDebut: 780,
            dateFin: JOUR,
            heureFin: 1020,
            ...surcharge,
        };
    }

    it('CA01 — refuse la route à un utilisateur sans le rôle admin [RG1]', async () => {
        const { technicienId, zoneId } = await preparer();
        await creerCreneau(t.prisma, {
            technicienId,
            zoneId,
            dateDebut: instantDuJour(JOUR, 840),
        });

        // Sans session : 401
        await request(serveur)
            .post(routeApercu(technicienId))
            .send(corpsValide())
            .expect(401);

        // Connecté, mais technicien ou client : 403
        for (const role of ['technicien', 'client'] as const) {
            const utilisateur = await creerUtilisateur(t.prisma, role);
            await request(serveur)
                .post(routeApercu(technicienId))
                .set('Cookie', await seConnecter(t.app, utilisateur))
                .send(corpsValide())
                .expect(403);
        }
    });

    it('CA02 — répond « introuvable » pour un technicien inexistant [—]', async () => {
        const { cookies } = await preparer();
        const client = await creerUtilisateur(t.prisma, 'client');

        // Un id inconnu, puis un id qui ne désigne pas un technicien
        for (const id of ['00000000-0000-4000-8000-000000000000', client.id]) {
            // L'écran (calendrier du technicien)…
            await request(serveur)
                .get(`${routeTechnicien(id)}/calendrier`)
                .set('Cookie', cookies)
                .expect(404);
            // … et la validation de la plage
            await request(serveur)
                .post(routeApercu(id))
                .set('Cookie', cookies)
                .send(corpsValide())
                .expect(404);
        }
    });

    it('CA07 — refuse un début ou une fin hors du pas de 30 min ou hors de 7h00–20h00 [RG2, RG3]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        await creerCreneau(t.prisma, {
            technicienId,
            zoneId,
            dateDebut: instantDuJour(JOUR, 840),
        });

        for (const surcharge of [
            { heureDebut: 795 }, // 13h15 : hors du pas
            { heureDebut: 390 }, // 6h30 : avant 7h00
            { heureDebut: 1230 }, // 20h30 : après 20h00
            { heureFin: 1005 }, // 16h45 : hors du pas
            { heureFin: 390 },
            { heureFin: 1230 },
        ]) {
            await request(serveur)
                .post(routeApercu(technicienId))
                .set('Cookie', cookies)
                .send(corpsValide(surcharge))
                .expect(400);
        }

        // Témoin : 7h00–20h00, bornes incluses, est accepté
        await request(serveur)
            .post(routeApercu(technicienId))
            .set('Cookie', cookies)
            .send(corpsValide({ heureDebut: 420, heureFin: 1200 }))
            .expect(200);
    });

    it('CA15 — ne supprime aucun créneau à la validation d’une plage : on passe à la confirmation [—]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const intervention = await creerIntervention(t.prisma, {
            technicienId,
        });
        // Un bloc réservé 14h00–16h00 et un créneau Libre à 16h30
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: intervention.id,
            jour: JOUR,
            debut: 840,
        });
        await creerCreneau(t.prisma, {
            technicienId,
            zoneId,
            dateDebut: instantDuJour(JOUR, 990),
        });
        const creneauxAvant = await t.prisma.creneau.findMany({
            orderBy: { date_debut: 'asc' },
        });
        const interventionAvant = await t.prisma.intervention.findUniqueOrThrow(
            {
                where: { id: intervention.id },
            },
        );

        const reponse = await request(serveur)
            .post(routeApercu(technicienId))
            .set('Cookie', cookies)
            .send(corpsValide())
            .expect(200);

        // Plage valide : les nombres de l'avertissement (US-02)…
        expect(reponse.body).toEqual({
            creneauxSupprimes: 5,
            interventionsTouchees: 1,
        });
        // … et rien n'est modifié en base
        expect(
            await t.prisma.creneau.findMany({ orderBy: { date_debut: 'asc' } }),
        ).toEqual(creneauxAvant);
        expect(
            await t.prisma.intervention.findUniqueOrThrow({
                where: { id: intervention.id },
            }),
        ).toEqual(interventionAvant);
    });
});
