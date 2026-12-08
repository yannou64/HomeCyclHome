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
    type OptionsIntervention,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';

// Onglets de supervision de l'admin, sur PostgreSQL. Le contenu, le tri, les
// filtres et la pagination sont faits par la requête SQL : un repository
// simulé n'en prouverait rien, d'où l'intégration.
// CA02 (onglet sélectionné à l'ouverture) et CA11 (libellé « Réalisée ·
// clôturée ») sont vérifiés à l'écran : repères *(manuel)* de la note.

type Ligne = { id: string; statut: string };
type Liste = {
    data: Ligne[];
    meta: { total: number; page: number; limit: number; totalPages: number };
};

const JOUR_MS = 24 * 60 * 60 * 1000;
// Un instant à n jours de maintenant (négatif = passé). Les tris « à venir /
// passées » dépendent de l'instant présent : des écarts d'un jour au moins
// rendent le test indépendant de l'heure à laquelle il tourne.
const dansJours = (n: number) => new Date(Date.now() + n * JOUR_MS);

describe('US-01 Consulter les interventions par onglet 2.0', () => {
    let t: ApplicationDeTest;
    let serveur: Server;
    let cookiesAdmin: string[];
    // Un client et un technicien communs : moins d'écritures par intervention
    let clientId: string;
    let technicienId: string;

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        const admin = await creerUtilisateur(t.prisma, 'admin');
        cookiesAdmin = await seConnecter(t.app, admin);
        clientId = (await creerUtilisateur(t.prisma, 'client')).id;
        technicienId = (await creerUtilisateur(t.prisma, 'technicien')).id;
    });

    afterAll(async () => {
        await t.app.close();
    });

    // Une intervention du client et du technicien communs, sauf mention contraire
    const intervention = (options: OptionsIntervention = {}) =>
        creerIntervention(t.prisma, { clientId, technicienId, ...options });

    const onglet = (nom: string, query: Record<string, string | number> = {}) =>
        request(serveur)
            .get('/api/admin/interventions')
            .query({ onglet: nom, ...query })
            .set('Cookie', cookiesAdmin);

    const ids = (reponse: request.Response) =>
        (reponse.body as Liste).data.map((l) => l.id);

    it("CA01 — un utilisateur sans le rôle admin n'accède ni aux onglets ni aux compteurs [RG1]", async () => {
        // Sans session : 401 ; connecté sans le rôle admin : 403
        await request(serveur).get('/api/admin/interventions').expect(401);
        await request(serveur)
            .get('/api/admin/interventions/compteurs')
            .expect(401);

        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            await request(serveur)
                .get('/api/admin/interventions')
                .query({ onglet: 'toutes' })
                .set('Cookie', cookies)
                .expect(403);
            await request(serveur)
                .get('/api/admin/interventions/compteurs')
                .set('Cookie', cookies)
                .expect(403);
        }
    });

    it("CA04 — le compteur de Conflits vaut le nombre d'interventions en conflit, chiffre que l'alerte du tableau de bord reprendra [RG2]", async () => {
        // Écart du 07/12/2026, option A : une seule méthode de comptage, que
        // l'alerte du tableau de bord (S9) réutilisera ; l'égalité des deux
        // chiffres sera re-prouvée avec l'alerte.
        for (let i = 0; i < 3; i++) await intervention({ statut: 'EnConflit' });
        await intervention({ statut: 'Planifiee' });
        await intervention({ statut: 'Planifiee' });
        await intervention({ statut: 'Realisee' });
        await intervention({ statut: 'Realisee', dateCloture: new Date() });
        await intervention({ statut: 'Annulee' });

        const reponse = await request(serveur)
            .get('/api/admin/interventions/compteurs')
            .set('Cookie', cookiesAdmin)
            .expect(200);

        // Trois compteurs (RG2) : Toutes n'en a pas
        expect(reponse.body).toEqual({
            conflits: 3,
            planifies: 2,
            aCloturer: 1,
        });
    });

    it("CA05 — l'onglet Conflits ne contient que les interventions en conflit, Planifiés que les planifiées [RG3]", async () => {
        const conflit = await intervention({ statut: 'EnConflit' });
        const planifiee = await intervention({ statut: 'Planifiee' });
        await intervention({ statut: 'Realisee' });
        await intervention({ statut: 'Annulee' });

        expect(ids(await onglet('conflits').expect(200))).toEqual([conflit.id]);
        expect(ids(await onglet('planifies').expect(200))).toEqual([
            planifiee.id,
        ]);
    });

    it("CA06 — une intervention réalisée sans date de clôture figure dans À clôturer, une réalisée clôturée n'y figure pas [RG3]", async () => {
        const aCloturer = await intervention({ statut: 'Realisee' });
        await intervention({ statut: 'Realisee', dateCloture: new Date() });
        await intervention({ statut: 'Planifiee' });

        expect(ids(await onglet('a-cloturer').expect(200))).toEqual([
            aCloturer.id,
        ]);
    });

    it("CA12 — les onglets Conflits et Planifiés sont triés par date d'intervention, la plus proche en premier [RG7]", async () => {
        // Créées dans le désordre : l'ordre de création ne doit pas compter
        const c3 = await intervention({
            statut: 'EnConflit',
            datePrevue: dansJours(9),
        });
        const c1 = await intervention({
            statut: 'EnConflit',
            datePrevue: dansJours(2),
        });
        const c2 = await intervention({
            statut: 'EnConflit',
            datePrevue: dansJours(5),
        });
        const p2 = await intervention({
            statut: 'Planifiee',
            datePrevue: dansJours(7),
        });
        const p1 = await intervention({
            statut: 'Planifiee',
            datePrevue: dansJours(1),
        });

        expect(ids(await onglet('conflits').expect(200))).toEqual([
            c1.id,
            c2.id,
            c3.id,
        ]);
        expect(ids(await onglet('planifies').expect(200))).toEqual([
            p1.id,
            p2.id,
        ]);
    });

    it("CA13 — l'onglet À clôturer est trié de la plus ancienne à la plus récente [RG7]", async () => {
        const recente = await intervention({
            statut: 'Realisee',
            datePrevue: dansJours(-1),
        });
        const ancienne = await intervention({
            statut: 'Realisee',
            datePrevue: dansJours(-20),
        });
        const milieu = await intervention({
            statut: 'Realisee',
            datePrevue: dansJours(-8),
        });
        // Clôturée, entre les deux plus anciennes : elle ne doit pas s'intercaler
        await intervention({
            statut: 'Realisee',
            datePrevue: dansJours(-12),
            dateCloture: new Date(),
        });

        expect(ids(await onglet('a-cloturer').expect(200))).toEqual([
            ancienne.id,
            milieu.id,
            recente.id,
        ]);
    });

    it("CA14 — l'onglet Toutes montre d'abord les interventions à venir, puis les passées de la plus récente à la plus ancienne, d'une page à l'autre [RG7]", async () => {
        // 19 à venir et 3 passées, créées dans le désordre : la page 1 finit
        // par la passée la plus récente, la page 2 porte les deux autres. Un
        // tri fait sur la page seule, et non dans la requête, échouerait ici.
        const passeeAncienne = await intervention({
            datePrevue: dansJours(-30),
            statut: 'Realisee',
        });
        const aVenir: string[] = [];
        for (let n = 19; n >= 1; n--) {
            aVenir.unshift(
                (await intervention({ datePrevue: dansJours(n) })).id,
            );
        }
        const passeeRecente = await intervention({
            datePrevue: dansJours(-1),
            statut: 'Annulee',
        });
        const passeeMilieu = await intervention({
            datePrevue: dansJours(-10),
            statut: 'EnConflit',
        });

        const page1 = ids(await onglet('toutes', { page: 1 }).expect(200));
        const page2 = ids(await onglet('toutes', { page: 2 }).expect(200));

        expect(page1).toEqual([...aVenir, passeeRecente.id]);
        expect(page2).toEqual([passeeMilieu.id, passeeAncienne.id]);
    });

    it('CA15 — dans Toutes, les filtres statut, technicien, zone et période ne gardent que les interventions correspondantes et se combinent [RG9]', async () => {
        const autreTechnicien = (await creerUtilisateur(t.prisma, 'technicien'))
            .id;
        const zone = (await creerZone(t.prisma)).id;
        const autreZone = (await creerZone(t.prisma)).id;

        // La zone d'une intervention est celle de ses créneaux réservés
        const dansLaZone = async (
            zoneId: string,
            options: OptionsIntervention,
        ) => {
            const i = await intervention(options);
            await creerCreneau(t.prisma, {
                technicienId: options.technicienId ?? technicienId,
                zoneId,
                dateDebut: options.datePrevue,
                statut: 'InterventionReservee',
                interventionId: i.id,
            });
            return i.id;
        };

        // Période du 01/03/2027 au 31/03/2027, bornes incluses, jours de Paris
        // (écart du 07/12/2026). 31/03 à 23h30 à Paris est encore dans la
        // période ; 01/04 à 0h30 à Paris (31/03 22h30 UTC) n'y est plus.
        const finDePeriode = instantDuJour('2027-03-31', 23 * 60 + 30);
        const horsPeriode = instantDuJour('2027-04-01', 30);
        const debutDePeriode = instantDuJour('2027-03-01', 8 * 60);

        const cible = await dansLaZone(zone, { datePrevue: finDePeriode });
        const cible2 = await dansLaZone(zone, { datePrevue: debutDePeriode });
        // Les autres, au milieu de la période, chacune à son heure : un même
        // technicien n'a qu'un créneau par instant (contrainte d'unicité)
        const milieu = (heure: number) =>
            instantDuJour('2027-03-15', heure * 60);
        const autreStatut = await dansLaZone(zone, {
            datePrevue: milieu(9),
            statut: 'Annulee',
        });
        const autreTech = await dansLaZone(zone, {
            datePrevue: finDePeriode,
            technicienId: autreTechnicien,
        });
        const zoneDifferente = await dansLaZone(autreZone, {
            datePrevue: milieu(10),
        });
        const apresPeriode = await dansLaZone(zone, {
            datePrevue: horsPeriode,
        });

        const filtre = async (query: Record<string, string>) =>
            ids(await onglet('toutes', query).expect(200)).sort();

        // Chaque filtre seul
        expect(await filtre({ statut: 'Annulee' })).toEqual([autreStatut]);
        expect(await filtre({ technicienId: autreTechnicien })).toEqual([
            autreTech,
        ]);
        expect(await filtre({ zoneId: autreZone })).toEqual([zoneDifferente]);
        expect(await filtre({ du: '2027-04-01', au: '2027-04-01' })).toEqual([
            apresPeriode,
        ]);

        // Les quatre combinés
        expect(
            await filtre({
                statut: 'Planifiee',
                technicienId,
                zoneId: zone,
                du: '2027-03-01',
                au: '2027-03-31',
            }),
        ).toEqual([cible, cible2].sort());
    });

    it('CA16 — une liste est paginée par 20, avec le total, la page courante et le nombre de pages [RG8]', async () => {
        for (let n = 1; n <= 25; n++) {
            await intervention({
                statut: 'Planifiee',
                datePrevue: dansJours(n),
            });
        }

        const page1 = (await onglet('planifies', { page: 1 }).expect(200))
            .body as Liste;
        const page2 = (await onglet('planifies', { page: 2 }).expect(200))
            .body as Liste;

        expect(page1.data).toHaveLength(20);
        expect(page1.meta).toEqual({
            total: 25,
            page: 1,
            limit: 20,
            totalPages: 2,
        });
        expect(page2.data).toHaveLength(5);
        expect(page2.meta).toEqual({
            total: 25,
            page: 2,
            limit: 20,
            totalPages: 2,
        });
    });
});
