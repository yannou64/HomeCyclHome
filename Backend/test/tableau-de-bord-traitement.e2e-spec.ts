import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import { creerIntervention, creerUtilisateur } from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';

// Passage d'une alerte du tableau de bord à sa page de traitement, sur
// PostgreSQL : on compare les chiffres de deux routes réelles, et le recalcul
// suit un traitement fait par la vraie route de l'onglet Conflits.
// CA01 à CA04 (destination d'un clic, zones non cliquables une à une) sont
// vérifiés à l'écran : repères *(manuel)* de la note.

type Alertes = { conflits: number; aCloturer: number };
type Compteurs = { conflits: number; planifies: number; aCloturer: number };

describe("US-02 Ouvrir la page de traitement d'une alerte 2.0", () => {
    let t: ApplicationDeTest;
    let serveur: Server;
    let cookiesAdmin: string[];
    let technicienId: string;

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        const admin = await creerUtilisateur(t.prisma, 'admin');
        cookiesAdmin = await seConnecter(t.app, admin);
        technicienId = (await creerUtilisateur(t.prisma, 'technicien')).id;
    });

    afterAll(async () => {
        await t.app.close();
    });

    // Les alertes du tableau de bord
    const alertes = async (): Promise<Alertes> =>
        (
            (
                await request(serveur)
                    .get('/api/admin/stats')
                    .set('Cookie', cookiesAdmin)
                    .expect(200)
            ).body as { alertes: Alertes }
        ).alertes;

    // Les compteurs que la page Interventions affiche sur ses onglets
    const compteursOnglets = async (): Promise<Compteurs> =>
        (
            await request(serveur)
                .get('/api/admin/interventions/compteurs')
                .set('Cookie', cookiesAdmin)
                .expect(200)
        ).body as Compteurs;

    it("CA05 — le compteur de la page ouverte depuis l'alerte des conflits ou des interventions à clôturer est égal au nombre de l'alerte [RG3, RG7]", async () => {
        // Un mélange de statuts : seuls les En conflit et les Réalisées non
        // clôturées doivent ressortir, des deux côtés
        await creerIntervention(t.prisma, {
            technicienId,
            statut: 'EnConflit',
        });
        await creerIntervention(t.prisma, {
            technicienId,
            statut: 'EnConflit',
        });
        await creerIntervention(t.prisma, {
            technicienId,
            statut: 'EnConflit',
        });
        await creerIntervention(t.prisma, { technicienId, statut: 'Realisee' });
        await creerIntervention(t.prisma, {
            technicienId,
            statut: 'Realisee',
            dateCloture: new Date(),
        });
        await creerIntervention(t.prisma, {
            technicienId,
            statut: 'Planifiee',
        });

        const alerte = await alertes();
        const page = await compteursOnglets();

        expect(alerte.conflits).toBe(3);
        expect(page.conflits).toBe(alerte.conflits);
        expect(alerte.aCloturer).toBe(1);
        expect(page.aCloturer).toBe(alerte.aCloturer);
    });

    it("CA07 — un conflit traité depuis l'onglet Conflits n'est plus compté au retour sur le tableau de bord [RG11]", async () => {
        const traite = await creerIntervention(t.prisma, {
            technicienId,
            statut: 'EnConflit',
        });
        await creerIntervention(t.prisma, {
            technicienId,
            statut: 'EnConflit',
        });
        expect((await alertes()).conflits).toBe(2);

        // Traitement par la vraie route de l'onglet : annulation par l'admin
        await request(serveur)
            .patch(`/api/admin/interventions/${traite.id}/statut`)
            .set('Cookie', cookiesAdmin)
            .send({
                statutAttendu: 'EnConflit',
                nouveauStatut: 'Annulee',
                motif: 'Client injoignable',
            })
            .expect(200);

        // Retour au tableau de bord : nouvel appel, alertes recalculées
        expect((await alertes()).conflits).toBe(1);
    });
});
