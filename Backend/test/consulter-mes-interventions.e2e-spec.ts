import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerIntervention,
    creerPhoto,
    creerUtilisateur,
    type UtilisateurDeTest,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';

// « Mes interventions », sur PostgreSQL : droits d'accès de bout en bout et
// contenu renvoyé par l'API. Le tri (CA04) dépend de l'instant présent : il
// est testé en unitaire avec une horloge simulée
// (get-client-interventions.use-case.spec.ts).

type Intervention = Record<string, unknown> & { id: string };

describe('US-01 Consulter mes interventions 2.0', () => {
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

    async function client(): Promise<{
        utilisateur: UtilisateurDeTest;
        cookies: string[];
    }> {
        const utilisateur = await creerUtilisateur(t.prisma, 'client');
        return { utilisateur, cookies: await seConnecter(t.app, utilisateur) };
    }

    const liste = (cookies: string[]) =>
        request(serveur).get('/api/interventions').set('Cookie', cookies);
    const detail = (cookies: string[], id: string) =>
        request(serveur).get(`/api/interventions/${id}`).set('Cookie', cookies);

    it('CA01 — un visiteur non connecté qui ouvre « Mes interventions » est renvoyé vers la connexion : la route exige une session [RG1]', async () => {
        // Le frontend redirige vers la connexion sur ce 401 (écart du 29/11/2026)
        await request(serveur).get('/api/interventions').expect(401);
    });

    it('CA02 — la liste d’un client connecté ne contient que ses propres interventions [RG1]', async () => {
        const c = await client();
        const autre = await client();
        const a = await creerIntervention(t.prisma, {
            clientId: c.utilisateur.id,
        });
        const b = await creerIntervention(t.prisma, {
            clientId: c.utilisateur.id,
        });
        await creerIntervention(t.prisma, { clientId: autre.utilisateur.id });

        const reponse = await liste(c.cookies).expect(200);

        const ids = (reponse.body as Intervention[]).map((i) => i.id).sort();
        expect(ids).toEqual([a.id, b.id].sort());
    });

    it('CA03 — l’intervention d’un autre client est refusée ; une intervention inexistante renvoie « introuvable » [RG1]', async () => {
        const c = await client();
        const autre = await client();
        const sienne = await creerIntervention(t.prisma, {
            clientId: autre.utilisateur.id,
        });

        await detail(c.cookies, sienne.id).expect(403);
        await detail(c.cookies, '00000000-0000-4000-8000-000000000000').expect(
            404,
        );
    });

    it('CA05 — une intervention montre sa date, l’heure de début et de fin arrondie, le forfait, le prix figé, l’adresse et son statut [RG2]', async () => {
        const c = await client();
        // Forfait de 45 min : la fin affichée est arrondie à 1h00 (RG16 de
        // « Réserver »), pas à 45 min
        const debut = new Date('2026-06-02T06:30:00.000Z');
        const i = await creerIntervention(t.prisma, {
            clientId: c.utilisateur.id,
            datePrevue: debut,
            dureeMinutes: 45,
        });
        const forfait = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: i.id },
            select: { historique_prix: { select: { forfait: true } } },
        });

        const [item] = (await liste(c.cookies).expect(200))
            .body as Intervention[];

        expect(item).toMatchObject({
            id: i.id,
            statut: 'Planifiee',
            debut: debut.toISOString(),
            fin: '2026-06-02T07:30:00.000Z',
            forfait: forfait.historique_prix.forfait.nom,
            prix: 59,
            adresse: {
                numero: null,
                rue: 'Rue de test',
                codePostal: '69003',
                ville: 'Lyon',
            },
        });
    });

    it('CA06 — le cycle est désigné par son libellé, celui que le client lui a donné [RG2]', async () => {
        const c = await client();
        const i = await creerIntervention(t.prisma, {
            clientId: c.utilisateur.id,
        });
        await t.prisma.cycle.update({
            where: { id: i.cycleId },
            data: { libelle: 'Mon vélo du dimanche' },
        });

        const [item] = (await liste(c.cookies).expect(200))
            .body as Intervention[];

        expect(item.cycle).toBe('Mon vélo du dimanche');
    });

    it('CA07 — le technicien d’une intervention réservée n’apparaît que par son prénom [RG3]', async () => {
        const c = await client();
        const i = await creerIntervention(t.prisma, {
            clientId: c.utilisateur.id,
        });
        await t.prisma.utilisateur.update({
            where: { id: i.technicienId },
            data: { prenom: 'Karim', nom: 'Benali' },
        });

        const reponses = [
            (await liste(c.cookies).expect(200)).body as Intervention[],
            [(await detail(c.cookies, i.id).expect(200)).body as Intervention],
        ];

        for (const [item] of reponses) {
            expect(item.technicienPrenom).toBe('Karim');
            const texte = JSON.stringify(item);
            expect(texte).not.toContain('Benali');
            expect(texte).not.toContain(i.technicienId);
        }
    });

    it('CA08 — une intervention En conflit est présentée comme « À reconfirmer », le libellé « En conflit » n’apparaît jamais [RG4]', async () => {
        const c = await client();
        const i = await creerIntervention(t.prisma, {
            clientId: c.utilisateur.id,
            statut: 'EnConflit',
        });

        const listeRenvoyee = (await liste(c.cookies).expect(200)).text;
        const detailRenvoye = await detail(c.cookies, i.id).expect(200);

        // Couleur de fond : vérifiée à l'écran (écart du 29/11/2026)
        expect((detailRenvoye.body as Intervention).statut).toBe(
            'AReconfirmer',
        );
        expect(listeRenvoyee).toContain('AReconfirmer');
        for (const texte of [listeRenvoyee, detailRenvoye.text]) {
            expect(texte).not.toContain('EnConflit');
        }
    });

    it('CA11 — le détail reprend ces informations avec le commentaire et les photos joints par le client [RG2, RG11]', async () => {
        const c = await client();
        const i = await creerIntervention(t.prisma, {
            clientId: c.utilisateur.id,
            commentaireClient: 'Digicode 4521B',
        });
        const photoClient = await creerPhoto(t.prisma, i.id, 'client');
        // Photo du technicien (à la clôture) : pas jointe par le client
        await creerPhoto(t.prisma, i.id, 'technicien');

        const [item] = (await liste(c.cookies).expect(200))
            .body as Intervention[];
        const fiche = (await detail(c.cookies, i.id).expect(200))
            .body as Intervention;

        // Les informations de la liste, puis le commentaire et les photos
        expect(fiche).toMatchObject(item);
        expect(fiche.commentaire).toBe('Digicode 4521B');
        expect(fiche.photos).toEqual([
            { id: photoClient.id, url: photoClient.url },
        ]);
    });

    it('CA12 — le commentaire partagé (technicien, admin, système) n’est jamais renvoyé au client [RG11]', async () => {
        const c = await client();
        const i = await creerIntervention(t.prisma, {
            clientId: c.utilisateur.id,
            commentaireTechnicien:
                '28/11/2026 10:00 — Admin : client difficile à joindre',
        });

        const textes = [
            (await liste(c.cookies).expect(200)).text,
            (await detail(c.cookies, i.id).expect(200)).text,
        ];

        for (const texte of textes) {
            expect(texte).not.toContain('client difficile à joindre');
            expect(texte).not.toContain('commentaireTechnicien');
        }
    });
});
