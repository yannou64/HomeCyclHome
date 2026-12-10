import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerAdresseDe,
    creerCycle,
    creerForfait,
    creerIntervention,
    creerUtilisateur,
    creerZone,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';

// Préparation d'une intervention par l'admin pour un client, sur PostgreSQL :
// droits d'accès de bout en bout, recherche des clients (filtres SQL),
// données du client, préremplissage depuis un conflit, refus du serveur.
// L'adresse hors zone (CA14) est testée en unitaire
// (verifier-demande-creation.use-case.spec.ts). CA03, CA05 et CA12 sont des
// critères *(manuel)*, vérifiés à l'écran.

type ClientTrouve = {
    id: string;
    prenom: string;
    nom: string;
    email: string;
    telephone: string;
};
type DonneesClient = {
    client: ClientTrouve;
    adresses: { id: string }[];
    cycles: { id: string }[];
};
type Preremplissage = {
    client: ClientTrouve;
    adresseId: string | null;
    cycleId: string | null;
    forfaitId: string | null;
    commentaireClient: string | null;
    dateOrigine: string;
};

const RECHERCHE = '/api/admin/interventions/creation/clients';
const VERIFICATION = '/api/admin/interventions/creation/verification';
const preremplissage = (id: string) =>
    `/api/admin/interventions/${id}/preremplissage`;

describe('US-01 Préparer une intervention pour un client 2.0', () => {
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

    // Une demande complète et valide : un client, son adresse dans une zone
    // active, son cycle et un forfait actif et tarifé
    async function demandeValide() {
        const client = await creerUtilisateur(t.prisma, 'client');
        const { adresseId } = await creerAdresseDe(t.prisma, client.id);
        const cycle = await creerCycle(t.prisma, client.id);
        const forfait = await creerForfait(t.prisma);
        await creerZone(t.prisma); // son tracé couvre l'adresse de test
        return {
            clientId: client.id,
            adresseId,
            cycleId: cycle.id,
            forfaitId: forfait.id,
        };
    }

    it("CA01 — refuse l'accès aux routes de création sans le rôle admin [RG1]", async () => {
        const conflit = await creerIntervention(t.prisma, {
            statut: 'EnConflit',
        });
        const demande = await demandeValide();

        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            const reponses = await Promise.all([
                request(serveur)
                    .get(RECHERCHE)
                    .query({ recherche: 'Test' })
                    .set('Cookie', cookies),
                request(serveur)
                    .get(`${RECHERCHE}/${demande.clientId}`)
                    .set('Cookie', cookies),
                request(serveur)
                    .get(preremplissage(conflit.id))
                    .set('Cookie', cookies),
                request(serveur)
                    .post(VERIFICATION)
                    .send(demande)
                    .set('Cookie', cookies),
                request(serveur)
                    .get('/api/admin/interventions/creation/horaires')
                    .query(demande)
                    .set('Cookie', cookies),
            ]);
            for (const r of reponses) expect(r.status).toBe(403);
        }
    });

    it('CA02 — préremplit le client, l’adresse, le cycle, le forfait et le commentaire du client depuis un conflit [RG3]', async () => {
        await creerZone(t.prisma);
        const conflit = await creerIntervention(t.prisma, {
            statut: 'EnConflit',
            commentaireClient: 'Code portail 1234',
        });

        const r = await request(serveur)
            .get(preremplissage(conflit.id))
            .set('Cookie', cookiesAdmin);

        expect(r.status).toBe(200);
        const p = r.body as Preremplissage;
        expect(p.client.id).toBe(conflit.clientId);
        expect(p.adresseId).toBe(conflit.adresseId);
        expect(p.cycleId).toBe(conflit.cycleId);
        expect(p.forfaitId).toBe(conflit.forfaitId);
        expect(p.commentaireClient).toBe('Code portail 1234');
    });

    it('CA04 — laisse vide une valeur préremplie devenue invalide : forfait désactivé, zone inactive [RG3]', async () => {
        // Seule zone qui couvre l'adresse : inactive
        await creerZone(t.prisma, { isActive: false });
        const conflit = await creerIntervention(t.prisma, {
            statut: 'EnConflit',
        });
        await t.prisma.forfait.update({
            where: { id: conflit.forfaitId },
            data: { is_actif: false },
        });

        const r = await request(serveur)
            .get(preremplissage(conflit.id))
            .set('Cookie', cookiesAdmin);

        expect(r.status).toBe(200);
        const p = r.body as Preremplissage;
        expect(p.forfaitId).toBeNull();
        expect(p.adresseId).toBeNull();
        // Les valeurs encore valides restent préremplies
        expect(p.cycleId).toBe(conflit.cycleId);
        expect(p.client.id).toBe(conflit.clientId);
    });

    it('CA06 — recherche sur le nom, le prénom, l’e-mail et le téléphone, à partir de deux caractères [RG2]', async () => {
        const client = await creerUtilisateur(t.prisma, 'client', {
            nom: 'Dupont',
            prenom: 'Mathilde',
            email: 'm.lavelo@exemple.test',
            telephone: '0612345678',
        });
        await creerUtilisateur(t.prisma, 'client', {
            nom: 'Martin',
            prenom: 'Paul',
            email: 'paul@exemple.test',
            telephone: '0798765432',
        });

        // Un fragment de chaque champ, casse ignorée pour le texte
        for (const recherche of ['dup', 'MATH', 'lavelo', '123456']) {
            const r = await request(serveur)
                .get(RECHERCHE)
                .query({ recherche })
                .set('Cookie', cookiesAdmin);
            expect(r.status).toBe(200);
            const ids = (r.body as ClientTrouve[]).map((c) => c.id);
            expect(ids).toEqual([client.id]);
        }
    });

    it('CA07 — ne lance aucune recherche avec moins de deux caractères [RG2]', async () => {
        await creerUtilisateur(t.prisma, 'client', { nom: 'Dupont' });

        for (const recherche of ['D', ' D ', '']) {
            const r = await request(serveur)
                .get(RECHERCHE)
                .query({ recherche })
                .set('Cookie', cookiesAdmin);
            expect(r.status).toBe(400);
        }
    });

    it('CA09 — ne renvoie que des utilisateurs de rôle client, actifs [RG2]', async () => {
        const client = await creerUtilisateur(t.prisma, 'client', {
            nom: 'Durand',
        });
        await creerUtilisateur(t.prisma, 'technicien', { nom: 'Durand' });
        await creerUtilisateur(t.prisma, 'admin', { nom: 'Durand' });
        // Un client inactif n'est pas proposé (écart du 10/12/2026)
        const inactif = await creerUtilisateur(t.prisma, 'client', {
            nom: 'Durand',
        });
        await t.prisma.utilisateur.update({
            where: { id: inactif.id },
            data: { is_actif: false },
        });

        const r = await request(serveur)
            .get(RECHERCHE)
            .query({ recherche: 'Durand' })
            .set('Cookie', cookiesAdmin);

        expect(r.status).toBe(200);
        expect((r.body as ClientTrouve[]).map((c) => c.id)).toEqual([
            client.id,
        ]);
    });

    it("CA11 — ne propose que les adresses et les cycles du client, et refuse ceux d'un autre client [RG4]", async () => {
        const demande = await demandeValide();
        // Une adresse dont le lien est désactivé ne lui appartient plus
        const ancienne = await creerAdresseDe(t.prisma, demande.clientId);
        await t.prisma.peutSeSituer.update({
            where: { id: ancienne.lienId },
            data: { is_valide: false },
        });
        // Les valeurs d'un autre client
        const autre = await creerUtilisateur(t.prisma, 'client');
        const adresseAutre = await creerAdresseDe(t.prisma, autre.id);
        const cycleAutre = await creerCycle(t.prisma, autre.id);

        const listes = await request(serveur)
            .get(`${RECHERCHE}/${demande.clientId}`)
            .set('Cookie', cookiesAdmin);
        expect(listes.status).toBe(200);
        const d = listes.body as DonneesClient;
        expect(d.adresses.map((a) => a.id)).toEqual([demande.adresseId]);
        expect(d.cycles.map((c) => c.id)).toEqual([demande.cycleId]);

        // Le serveur refuse une valeur d'un autre client envoyée directement
        const adresse = await request(serveur)
            .post(VERIFICATION)
            .send({ ...demande, adresseId: adresseAutre.adresseId })
            .set('Cookie', cookiesAdmin);
        expect(adresse.status).toBe(404);
        const cycle = await request(serveur)
            .post(VERIFICATION)
            .send({ ...demande, cycleId: cycleAutre.id })
            .set('Cookie', cookiesAdmin);
        expect(cycle.status).toBe(404);
        // La demande du client lui-même est acceptée
        const valide = await request(serveur)
            .post(VERIFICATION)
            .send(demande)
            .set('Cookie', cookiesAdmin);
        expect(valide.status).toBe(204);
    });

    it('CA13 — ne propose que les forfaits actifs et tarifés [—]', async () => {
        const tarife = await creerForfait(t.prisma);
        await creerForfait(t.prisma, { isActif: false });
        await creerForfait(t.prisma, { prix: null });

        // La liste du formulaire est celle du tunnel de réservation : une
        // seule définition de « proposable » (forfaits.prisma.repository.ts)
        const r = await request(serveur)
            .get('/api/forfaits')
            .set('Cookie', cookiesAdmin);

        expect(r.status).toBe(200);
        expect((r.body as { id: string }[]).map((f) => f.id)).toEqual([
            tarife.id,
        ]);
    });

    it('CA15 — refuse une demande sans adresse, sans cycle ou sans forfait [—]', async () => {
        const demande = await demandeValide();

        for (const champ of ['adresseId', 'cycleId', 'forfaitId'] as const) {
            const incomplete: Record<string, string> = { ...demande };
            delete incomplete[champ];
            const r = await request(serveur)
                .post(VERIFICATION)
                .send(incomplete)
                .set('Cookie', cookiesAdmin);
            expect(r.status).toBe(400);
        }
    });
});
