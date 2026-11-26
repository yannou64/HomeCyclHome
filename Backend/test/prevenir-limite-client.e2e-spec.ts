import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import { creerIntervention, creerUtilisateur } from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import type { StatutIntervention } from '../src/generated/prisma/enums';

// Comptage des interventions Planifiées du client connecté, demandé par le
// tunnel à son entrée. Testé sur PostgreSQL : c'est le filtre de la requête
// (statut, client) qui fait la règle, un simulacre ne le prouverait pas.
describe('US-01 Prévenir le client qui a atteint sa limite 2.0', () => {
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

    // Crée les interventions du client, une par statut donné
    async function donnerInterventions(
        clientId: string,
        statuts: StatutIntervention[],
    ) {
        for (const statut of statuts) {
            await creerIntervention(t.prisma, { clientId, statut });
        }
    }

    // Demande le comptage avec la session du client
    async function compter(
        client: Awaited<ReturnType<typeof creerUtilisateur>>,
    ) {
        const cookies = await seConnecter(t.app, client);
        return request(serveur)
            .get('/api/interventions/limite')
            .set('Cookie', cookies)
            .expect(200);
    }

    it('CA01 — un client connecté avec 3 interventions Planifiées est prévenu qu’il ne peut pas réserver [RG19]', async () => {
        const client = await creerUtilisateur(t.prisma, 'client');
        await donnerInterventions(client.id, [
            'Planifiee',
            'Planifiee',
            'Planifiee',
        ]);

        const reponse = await compter(client);

        expect(reponse.body).toEqual({ planifiees: 3, limiteAtteinte: true });
    });

    it('CA04 — 2 interventions planifiées et 1 en conflit : le client peut réserver, les En conflit ne comptent pas [RG19]', async () => {
        const client = await creerUtilisateur(t.prisma, 'client');
        await donnerInterventions(client.id, [
            'Planifiee',
            'Planifiee',
            'EnConflit',
        ]);

        const reponse = await compter(client);

        expect(reponse.body).toEqual({ planifiees: 2, limiteAtteinte: false });
    });

    it('CA05 — les interventions Réalisées ou Annulées ne comptent pas dans la limite [RG19]', async () => {
        const client = await creerUtilisateur(t.prisma, 'client');
        // Sans le filtre, ces 5 interventions dépasseraient la limite
        await donnerInterventions(client.id, [
            'Planifiee',
            'Realisee',
            'Realisee',
            'Annulee',
            'Annulee',
        ]);

        const reponse = await compter(client);

        expect(reponse.body).toEqual({ planifiees: 1, limiteAtteinte: false });
    });

    it('CA07 — un client non connecté n’est pas contrôlé à l’entrée : la route de comptage exige une session [RG19]', async () => {
        // Le tunnel n'appelle la route que pour un client connecté ; sans
        // session, aucun comptage n'a lieu (écart du 26/11/2026)
        await request(serveur).get('/api/interventions/limite').expect(401);
    });

    it('CA08 — le comptage ne porte que sur les interventions du client connecté [RG19]', async () => {
        const client = await creerUtilisateur(t.prisma, 'client');
        const autreClient = await creerUtilisateur(t.prisma, 'client');
        await donnerInterventions(autreClient.id, [
            'Planifiee',
            'Planifiee',
            'Planifiee',
        ]);
        await donnerInterventions(client.id, ['Planifiee']);

        const reponse = await compter(client);

        expect(reponse.body).toEqual({ planifiees: 1, limiteAtteinte: false });
    });
});
