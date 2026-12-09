import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerIntervention,
    creerUtilisateur,
    type UtilisateurDeTest,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';

// Annulation ou signalement par le technicien, sur PostgreSQL : droits
// d'accès de bout en bout (guard des rôles, propriétaire) et validations du
// motif par le vrai ValidationPipe. Route : POST …/:id/conflit.
// Le refus du statut (CA02) et l'absence de refus lié à l'heure (CA03) sont
// la logique du use case : tests unitaires
// (mettre-intervention-en-conflit.use-case.spec.ts). L'écran Explications,
// ses libellés et l'avertissement se vérifient à l'écran (CA04 à CA06,
// critères manuels).

const UNE_HEURE = 60 * 60 * 1000;
const COMMENTAIRE_EXISTANT = 'Texte existant';

type Corps = { action?: unknown; motif?: unknown };
const ACTIONS = ['annulation', 'signalement'] as const;

describe("US-01 Expliquer l'annulation ou le problème 2.0", () => {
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

    async function connecte(
        role: 'client' | 'technicien' | 'admin',
    ): Promise<{ utilisateur: UtilisateurDeTest; cookies: string[] }> {
        const utilisateur = await creerUtilisateur(t.prisma, role);
        return { utilisateur, cookies: await seConnecter(t.app, utilisateur) };
    }

    const envoyer = (cookies: string[], id: string, corps: Corps) =>
        request(serveur)
            .post(`/api/technicien/interventions/${id}/conflit`)
            .set('Cookie', cookies)
            .send(corps);

    // Une intervention planifiée du technicien, qui commence dans une heure,
    // avec un commentaire partagé déjà rempli : on voit s'il a bougé
    const planifiee = (technicienId: string) =>
        creerIntervention(t.prisma, {
            technicienId,
            datePrevue: new Date(Date.now() + UNE_HEURE),
            commentaireTechnicien: COMMENTAIRE_EXISTANT,
        });

    // Ce qu'un refus ne doit jamais modifier : statut et commentaire
    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: { statut: true, commentaire_technicien: true },
        });

    async function inchangee(id: string) {
        expect(await enBase(id)).toEqual({
            statut: 'Planifiee',
            commentaire_technicien: COMMENTAIRE_EXISTANT,
        });
    }

    it('CA01 — un utilisateur d’un autre rôle, ou un technicien pour l’intervention d’un collègue, est refusé [RG1]', async () => {
        const collegue = await creerUtilisateur(t.prisma, 'technicien');
        const intervention = await planifiee(collegue.id);

        for (const action of ACTIONS) {
            const corps = { action, motif: 'Client absent.' };

            // Autre rôle : refusé par le guard
            for (const role of ['client', 'admin'] as const) {
                const autre = await connecte(role);
                await envoyer(autre.cookies, intervention.id, corps).expect(
                    403,
                );
            }

            // Technicien, mais pas le sien : refusé par le use case
            const moi = await connecte('technicien');
            await envoyer(moi.cookies, intervention.id, corps).expect(403);
        }

        // Aucun refus n'a rien modifié
        await inchangee(intervention.id);
    });

    it('CA08 — un motif vide ou fait seulement d’espaces est refusé [RG3]', async () => {
        const moi = await connecte('technicien');
        const intervention = await planifiee(moi.utilisateur.id);

        for (const action of ACTIONS) {
            // Absent, vide, ou seulement des espaces (retirés par le DTO :
            // écart du 08/12/2026)
            for (const motif of [undefined, '', '    ', ' \n\t ']) {
                const r = await envoyer(moi.cookies, intervention.id, {
                    action,
                    motif,
                }).expect(400);
                expect(JSON.stringify(r.body)).toContain(
                    'Le motif est obligatoire.',
                );
            }
        }

        await inchangee(intervention.id);
    });

    it('CA09 — un motif de plus de 500 caractères envoyé au serveur est refusé, 500 sont acceptés [RG3]', async () => {
        const moi = await connecte('technicien');

        for (const action of ACTIONS) {
            const intervention = await planifiee(moi.utilisateur.id);

            // 501 caractères : refusé, rien n'est modifié
            const r = await envoyer(moi.cookies, intervention.id, {
                action,
                motif: 'a'.repeat(501),
            }).expect(400);
            expect(JSON.stringify(r.body)).toContain('500 caractères');
            await inchangee(intervention.id);

            // 500 caractères : la limite elle-même est acceptée
            await envoyer(moi.cookies, intervention.id, {
                action,
                motif: 'a'.repeat(500),
            }).expect(200);
        }
    });
});
