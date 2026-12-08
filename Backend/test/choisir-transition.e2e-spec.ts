import type { Server } from 'http';
import { randomUUID } from 'crypto';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import { creerIntervention, creerUtilisateur } from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';

// Statuts permis d'une intervention, sur PostgreSQL : droits d'accès de bout
// en bout, « introuvable », et l'action « Modifier le statut » de la fiche.
// Le tableau des transitions (CA03 à CA08) est testé en unitaire
// (shared/domain/transitions-intervention.spec.ts), les refus du serveur
// (CA10 à CA13) sur le use case (modifier-statut-intervention.use-case.spec.ts).

describe('US-01 Choisir une transition permise 2.0', () => {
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

    const statutsPermis = (id: string, cookies = cookiesAdmin) =>
        request(serveur)
            .get(`/api/admin/interventions/${id}/statuts-permis`)
            .set('Cookie', cookies);

    it('CA01 — un utilisateur sans le rôle admin ne peut pas demander les statuts permis [RG1]', async () => {
        const i = await creerIntervention(t.prisma);
        const client = await creerUtilisateur(t.prisma, 'client');
        const technicien = await creerUtilisateur(t.prisma, 'technicien');

        // Sans session : 401 ; avec une session sans le rôle admin : 403
        await request(serveur)
            .get(`/api/admin/interventions/${i.id}/statuts-permis`)
            .expect(401);
        await statutsPermis(i.id, await seConnecter(t.app, client)).expect(403);
        await statutsPermis(i.id, await seConnecter(t.app, technicien)).expect(
            403,
        );
        await statutsPermis(i.id).expect(200);
    });

    it('CA02 — les statuts d’une intervention inexistante renvoient une erreur « introuvable » [—]', async () => {
        const reponse = await statutsPermis(randomUUID()).expect(404);
        expect((reponse.body as { message: string }).message).toMatch(
            /introuvable/i,
        );
    });

    it('CA09 — la fiche d’une intervention Annulée ou Réalisée clôturée ne propose pas « Modifier le statut » [RG4]', async () => {
        const annulee = await creerIntervention(t.prisma, {
            statut: 'Annulee',
        });
        const cloturee = await creerIntervention(t.prisma, {
            statut: 'Realisee',
            dateCloture: new Date(),
        });
        // Témoin : une Réalisée non clôturée le propose
        const aCloturer = await creerIntervention(t.prisma, {
            statut: 'Realisee',
        });

        const actions = async (id: string) =>
            (
                (
                    await request(serveur)
                        .get(`/api/admin/interventions/${id}`)
                        .set('Cookie', cookiesAdmin)
                        .expect(200)
                ).body as { actions: string[] }
            ).actions;

        expect(await actions(annulee.id)).not.toContain('modifier-statut');
        expect(await actions(cloturee.id)).not.toContain('modifier-statut');
        expect(await actions(aCloturer.id)).toContain('modifier-statut');
    });
});
