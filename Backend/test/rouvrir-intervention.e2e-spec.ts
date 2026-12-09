import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerIntervention,
    creerPaiement,
    creerUtilisateur,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';

// Réouverture d'une intervention clôturée par l'admin, sur PostgreSQL :
// droits d'accès, date vidée, trace, refus d'une intervention non
// clôturée, concurrence et tout ou rien. La séquence ne lit rien avant
// d'écrire : tout repose sur l'écriture conditionnelle, d'où des tests
// d'intégration seulement.

// Clôturée le 03/11/2026, avec un commentaire existant
const CLOTURE = instantDuJour('2026-11-03', 0);
const JUSTIFICATION =
    '03/11/2026 10:00 — Admin : Clôture · Justification de l’écart : Remise accordée';

// Une entrée de l'admin : « JJ/MM/AAAA HH:MM — Admin : … »
const ENTREE_ADMIN = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Admin : /;

describe('US-03 Rouvrir une intervention clôturée 2.0', () => {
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

    // Une Réalisée clôturée (ou non), payée de ce montant (59 € = le prix
    // figé par défaut des fabriques)
    async function realisee(
        o: { cloturee?: boolean; montant?: number; commentaire?: string } = {},
    ) {
        const i = await creerIntervention(t.prisma, {
            statut: 'Realisee',
            dateCloture: o.cloturee === false ? undefined : CLOTURE,
            commentaireTechnicien: o.commentaire ?? 'Texte existant',
        });
        await creerPaiement(t.prisma, i.id, {
            montant: o.montant ?? 59,
            mode: 'Carte bancaire',
            date: instantDuJour('2026-11-02', 0),
        });
        return i;
    }

    const rouvrir = (id: string, cookies: string[] = cookiesAdmin) =>
        request(serveur)
            .delete(`/api/admin/interventions/${id}/cloture`)
            .set('Cookie', cookies);

    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: {
                statut: true,
                date_cloture: true,
                commentaire_technicien: true,
            },
        });

    // Appel réel de $transaction, pour l'envelopper dans un espion
    const transaction = (...args: unknown[]) =>
        (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
            ...args,
        );

    it('CA01 — un utilisateur sans le rôle admin est refusé [RG1]', async () => {
        const i = await realisee();

        // Sans session : 401 ; avec une session sans le rôle admin : 403
        await rouvrir(i.id, []).expect(401);
        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            await rouvrir(i.id, cookies).expect(403);
        }
        expect((await enBase(i.id)).date_cloture).toEqual(CLOTURE);
    });

    it('CA05 — la confirmation acceptée vide la date de clôture, et l’intervention reste Réalisée [RG11]', async () => {
        const i = await realisee();

        await rouvrir(i.id).expect(204);

        const apres = await enBase(i.id);
        expect(apres.date_cloture).toBeNull();
        expect(apres.statut).toBe('Realisee');
    });

    it('CA08 — la justification déjà écrite reste dans le commentaire partagé ; une nouvelle clôture avec écart en redemande une [RG8]', async () => {
        // Payée 40 € pour 59 € : clôturée avec une justification
        const i = await realisee({ montant: 40, commentaire: JUSTIFICATION });

        await rouvrir(i.id).expect(204);

        // La justification est toujours là, sous la trace du décochage
        const lignes = (
            (await enBase(i.id)).commentaire_technicien ?? ''
        ).split('\n');
        expect(lignes.slice(1)).toEqual([JUSTIFICATION]);

        // Reclôturer sans nouvelle justification est refusé
        const r = await request(serveur)
            .patch(`/api/admin/interventions/${i.id}/controle`)
            .set('Cookie', cookiesAdmin)
            .send({
                paiement: {
                    montant: 40,
                    mode: 'Carte bancaire',
                    dateEncaissement: '2026-11-02',
                },
                cloturer: true,
            })
            .expect(400);
        expect(r.body).toMatchObject({ code: 'JUSTIFICATION_OBLIGATOIRE' });
        expect((await enBase(i.id)).date_cloture).toBeNull();
    });

    it('CA09 — le décochage est concaténé en tête du commentaire partagé : date, heure, « Admin » et l’action [RG12]', async () => {
        const i = await realisee();

        await rouvrir(i.id).expect(204);

        const [entree, ...reste] = (
            (await enBase(i.id)).commentaire_technicien ?? ''
        ).split('\n');
        expect(entree).toMatch(ENTREE_ADMIN);
        expect(entree).toContain('Clôture retirée');
        expect(reste).toEqual(['Texte existant']);
    });

    it('CA10 — un décochage envoyé sur une intervention non clôturée est refusé [RG11]', async () => {
        const i = await realisee({ cloturee: false });

        const r = await rouvrir(i.id).expect(409);

        expect(r.body).toMatchObject({ code: 'NON_CLOTUREE' });
        const apres = await enBase(i.id);
        expect(apres.date_cloture).toBeNull();
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });

    it('CA11 — de deux décochages simultanés, un seul s’applique : l’autre est refusé et rien n’est écrit deux fois [RG13]', async () => {
        const i = await realisee();

        const reponses = await Promise.all([rouvrir(i.id), rouvrir(i.id)]);

        expect(reponses.map((r) => r.status).sort()).toEqual([204, 409]);
        const lignes = (
            (await enBase(i.id)).commentaire_technicien ?? ''
        ).split('\n');
        // Une seule trace au-dessus du texte existant
        expect(lignes).toHaveLength(2);
        expect(lignes[1]).toBe('Texte existant');
    });

    it('CA12 — si une écriture échoue, rien n’est modifié : date et commentaire sont tout ou rien [RG13]', async () => {
        const i = await realisee();
        // Panne provoquée à la toute fin de la transaction : toutes ses
        // écritures ont eu lieu, puis l'exception les annule
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (fn: unknown) =>
                transaction(async (tx: unknown) => {
                    await (fn as (tx: unknown) => Promise<unknown>)(tx);
                    throw new Error('Panne simulée');
                }),
            );

        await rouvrir(i.id).expect(500);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(apres.date_cloture).toEqual(CLOTURE);
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });
});
