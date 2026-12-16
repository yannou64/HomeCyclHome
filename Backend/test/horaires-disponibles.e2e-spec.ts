import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerCreneau,
    creerForfait,
    creerUtilisateur,
    creerZone,
} from './helpers/fabriques';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
} from '../src/shared/domain/jour-travail';

// La route des horaires est publique : le tunnel propose des rendez-vous avant
// toute connexion. Les autres critères de l'US sont testés en unitaire
// (use case et shared/domain).
describe('US-02 Calculer et proposer les horaires disponibles 2.0', () => {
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

    it('CA01 — un visiteur sans session demande les horaires : la demande aboutit, la route est publique [RG1]', async () => {
        const zone = await creerZone(t.prisma);
        const forfait = await creerForfait(t.prisma, { dureeMinutes: 60 });
        const technicien = await creerUtilisateur(t.prisma, 'technicien');

        // Demain, de 8h00 à 10h00 à Paris : un seul bloc de 60 min, à 8h30
        const demain = ajouterJours(aujourdHui(), 1);
        for (const minutes of [480, 510, 540, 570]) {
            await creerCreneau(t.prisma, {
                technicienId: technicien.id,
                zoneId: zone.id,
                dateDebut: instantDuJour(demain, minutes),
            });
        }

        // Aucun cookie : la requête est anonyme
        const reponse = await request(serveur)
            .get('/api/horaires')
            .query({ zoneId: zone.id, forfaitId: forfait.id })
            .expect(200);

        expect(reponse.body).toEqual({
            periode: { debut: demain, fin: ajouterJours(aujourdHui(), 30) },
            horaires: [
                {
                    debut: instantDuJour(demain, 510).toISOString(),
                    fin: instantDuJour(demain, 570).toISOString(),
                },
            ],
            // Bornes de la grille (RG15) : 8h30 → 8h00, fin 9h30 → 10h00
            grille: { debut: '08:00', fin: '10:00' },
        });
    });

    it('CA22 — la liste des forfaits du tunnel ne contient que les forfaits actifs avec un prix actif [RG3]', async () => {
        // Le seul forfait attendu : actif, prix commencé hier, sans fin
        const tarife = await creerForfait(t.prisma);
        // Actif mais jamais tarifé
        await creerForfait(t.prisma, { prix: null });
        // Tarifé mais inactif
        await creerForfait(t.prisma, { isActif: false });
        // Actif, mais son seul prix ne commence que demain : pas encore actif
        const programme = await creerForfait(t.prisma, { prix: null });
        await t.prisma.historiquePrixForfait.create({
            data: {
                forfait_id: programme.id,
                montant: 49,
                date_debut: new Date(Date.now() + 24 * 60 * 60 * 1000),
            },
        });

        // Route publique du tunnel, sans session
        const reponse = await request(serveur).get('/api/forfaits').expect(200);

        const ids = (reponse.body as Array<{ id: string }>).map((f) => f.id);
        expect(ids).toEqual([tarife.id]);
    });
});
