import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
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

// Tableau de bord de l'admin, sur PostgreSQL. Ce qui dépend des requêtes
// (zone inactive écartée, statut du créneau indifférent, égalité avec les
// compteurs des onglets, recalcul) ne se prouve pas sur un simulacre.
// La règle des 15 jours, le libellé et le tri sont testés en unitaire
// (get-admin-stats.use-case.spec.ts).
// CA13 (ordre des alertes), CA14 (alerte à zéro masquée) et CA15 (« Rien à
// traiter ») sont vérifiés à l'écran : repères *(manuel)* de la note.

type ZoneAlerte = {
    id: string;
    nom: string;
    couleur: string;
    couverteJusquau: string | null;
};
type TableauDeBord = {
    alertes: { conflits: number; couverture: ZoneAlerte[]; aCloturer: number };
    chiffres: {
        interventionsPlanifiees: number;
        zonesActives: number;
        techniciensActifs: number;
    };
};
type Compteurs = { conflits: number; planifies: number; aCloturer: number };

// Un instant à 10h00, heure de Paris, dans n jours (négatif = passé). Les
// écarts sont de plusieurs jours : le test ne dépend pas de l'heure où il tourne.
const dansJours = (n: number) =>
    instantDuJour(ajouterJours(aujourdHui(), n), 600);

describe('US-01 Afficher les alertes et les chiffres clés 2.0', () => {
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

    const tableauDeBord = async (): Promise<TableauDeBord> =>
        (
            await request(serveur)
                .get('/api/admin/stats')
                .set('Cookie', cookiesAdmin)
                .expect(200)
        ).body as TableauDeBord;

    const compteursOnglets = async (): Promise<Compteurs> =>
        (
            await request(serveur)
                .get('/api/admin/interventions/compteurs')
                .set('Cookie', cookiesAdmin)
                .expect(200)
        ).body as Compteurs;

    const idsCouverture = async () =>
        (await tableauDeBord()).alertes.couverture.map((z) => z.id);

    it("CA01 — un utilisateur sans le rôle admin n'accède pas au tableau de bord [RG1]", async () => {
        // Sans session : 401 ; connecté sans le rôle admin : 403
        await request(serveur).get('/api/admin/stats').expect(401);

        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            await request(serveur)
                .get('/api/admin/stats')
                .set('Cookie', cookies)
                .expect(403);
        }
    });

    it("CA02 — l'alerte des conflits indique leur nombre, égal au compteur de l'onglet Conflits [RG3, RG10]", async () => {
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
            statut: 'Planifiee',
        });

        const { alertes } = await tableauDeBord();

        expect(alertes.conflits).toBe(2);
        expect(alertes.conflits).toBe((await compteursOnglets()).conflits);
    });

    it("CA03 — l'alerte des interventions à clôturer indique leur nombre, égal au compteur de l'onglet À clôturer [RG7, RG10]", async () => {
        await creerIntervention(t.prisma, { technicienId, statut: 'Realisee' });
        await creerIntervention(t.prisma, { technicienId, statut: 'Realisee' });
        await creerIntervention(t.prisma, {
            technicienId,
            statut: 'Planifiee',
        });

        const { alertes } = await tableauDeBord();

        expect(alertes.aCloturer).toBe(2);
        expect(alertes.aCloturer).toBe((await compteursOnglets()).aCloturer);
    });

    it("CA04 — une intervention Réalisée clôturée n'est pas comptée dans les interventions à clôturer [RG7]", async () => {
        await creerIntervention(t.prisma, {
            technicienId,
            statut: 'Realisee',
            dateCloture: new Date(),
        });
        await creerIntervention(t.prisma, { technicienId, statut: 'Realisee' });

        expect((await tableauDeBord()).alertes.aCloturer).toBe(1);
    });

    it("CA09 — une zone inactive n'est jamais listée, quels que soient ses créneaux [RG6]", async () => {
        // Les trois situations qui signaleraient une zone active
        const sansCreneau = await creerZone(t.prisma, { isActive: false });
        const passee = await creerZone(t.prisma, { isActive: false });
        const proche = await creerZone(t.prisma, { isActive: false });
        await creerCreneau(t.prisma, {
            technicienId,
            zoneId: passee.id,
            dateDebut: dansJours(-3),
        });
        await creerCreneau(t.prisma, {
            technicienId,
            zoneId: proche.id,
            dateDebut: dansJours(3),
        });

        const ids = await idsCouverture();

        expect(ids).not.toContain(sansCreneau.id);
        expect(ids).not.toContain(passee.id);
        expect(ids).not.toContain(proche.id);
    });

    it('CA10 — le dernier créneau compte quel que soit son statut, tous techniciens confondus [RG4]', async () => {
        const autreTechnicien = (await creerUtilisateur(t.prisma, 'technicien'))
            .id;
        const intervention = await creerIntervention(t.prisma, {
            technicienId: autreTechnicien,
        });
        // reservee : dernier créneau « Intervention réservée » dans 5 jours
        const reservee = await creerZone(t.prisma);
        await creerCreneau(t.prisma, {
            technicienId,
            zoneId: reservee.id,
            dateDebut: dansJours(2),
        });
        await creerCreneau(t.prisma, {
            technicienId: autreTechnicien,
            zoneId: reservee.id,
            dateDebut: dansJours(5),
            statut: 'InterventionReservee',
            interventionId: intervention.id,
        });
        // deplacement : un Libre dans 5 jours, mais un « Déplacement » d'un
        // autre technicien dans 30 jours la couvre au-delà de 15 jours
        const deplacement = await creerZone(t.prisma);
        await creerCreneau(t.prisma, {
            technicienId,
            zoneId: deplacement.id,
            dateDebut: dansJours(5),
        });
        await creerCreneau(t.prisma, {
            technicienId: autreTechnicien,
            zoneId: deplacement.id,
            dateDebut: dansJours(30),
            statut: 'Deplacement',
        });

        const { couverture } = (await tableauDeBord()).alertes;

        expect(couverture.map((z) => z.id)).toEqual([reservee.id]);
        expect(couverture[0].couverteJusquau).toBe(
            ajouterJours(aujourdHui(), 5),
        );
    });

    it('CA17 — avec deux zones actives et une inactive, « Zones actives » vaut 2 [RG9]', async () => {
        await creerZone(t.prisma);
        await creerZone(t.prisma);
        await creerZone(t.prisma, { isActive: false });

        expect((await tableauDeBord()).chiffres.zonesActives).toBe(2);
    });

    it('CA18 — une intervention mise en conflit depuis le dernier affichage est comptée au retour : alertes et chiffres recalculés [RG11]', async () => {
        const intervention = await creerIntervention(t.prisma, {
            technicienId,
            statut: 'Planifiee',
        });
        const avant = await tableauDeBord();
        expect(avant.alertes.conflits).toBe(0);
        expect(avant.chiffres.interventionsPlanifiees).toBe(1);

        // Mise en conflit entre deux affichages (directement en base : c'est
        // le recalcul qu'on vérifie, pas la transition)
        await t.prisma.intervention.update({
            where: { id: intervention.id },
            data: { statut: 'EnConflit' },
        });

        const apres = await tableauDeBord();
        expect(apres.alertes.conflits).toBe(1);
        expect(apres.chiffres.interventionsPlanifiees).toBe(0);
    });
});
