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
import { aujourdHui, instantDuJour } from '../src/shared/domain/jour-travail';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../src/features/intervention/repositories/interventions.repository.interface';

// Déclaration confirmée par le technicien, sur PostgreSQL : statut, paiement
// et trace écrits en une seule transaction, conditionnée au statut Planifiée.
// La confirmation courte et le renoncement se vérifient à l'écran (CA01,
// CA02, critères manuels) : renoncer n'appelle pas le serveur.

const UNE_HEURE = 60 * 60 * 1000;

// « 09/12/2026 14:05 — Technicien : » en tête d'une entrée
const ENTETE_TECHNICIEN = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Technicien : /;

describe('US-02 Confirmer la déclaration 2.0', () => {
    let t: ApplicationDeTest;
    let serveur: Server;
    let moi: { utilisateur: UtilisateurDeTest; cookies: string[] };

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        const utilisateur = await creerUtilisateur(t.prisma, 'technicien');
        moi = { utilisateur, cookies: await seConnecter(t.app, utilisateur) };
    });

    afterAll(async () => {
        await t.app.close();
    });

    const declarer = (id: string, corps: Record<string, unknown>) =>
        request(serveur)
            .post(`/api/technicien/interventions/${id}/declaration`)
            .set('Cookie', moi.cookies)
            .send(corps);

    // Une intervention du technicien connecté, commencée il y a une heure
    const commencee = (options: { commentaireTechnicien?: string } = {}) =>
        creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
            datePrevue: new Date(Date.now() - UNE_HEURE),
            ...options,
        });

    // Ce que la déclaration écrit, relu en base
    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: {
                statut: true,
                date_cloture: true,
                commentaire_technicien: true,
                paiement: {
                    select: {
                        montant_total: true,
                        mode_paiement: true,
                        date_paiement: true,
                    },
                },
            },
        });

    it('CA03 — une déclaration confirmée fait passer l’intervention Réalisée, sans date de clôture [RG8]', async () => {
        const i = await commencee();

        const r = await declarer(i.id, {
            montant: 59,
            mode: 'Espèces',
        }).expect(200);

        expect(r.body).toEqual({ statut: 'Realisee' });
        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Realisee');
        expect(apres.date_cloture).toBeNull();
    });

    it('CA04 — le paiement est écrit avec le montant, le mode et la date du jour (fuseau d’exploitation), dans la même transaction [RG6, RG8]', async () => {
        const i = await commencee();

        await declarer(i.id, {
            montant: 72.5,
            mode: 'Carte bancaire',
        }).expect(200);

        const apres = await enBase(i.id);
        // Écrit avec le statut : l'un ne va pas sans l'autre (CA07)
        expect(apres.statut).toBe('Realisee');
        expect(Number(apres.paiement?.montant_total)).toBe(72.5);
        expect(apres.paiement?.mode_paiement).toBe('Carte bancaire');
        // Le jour de Paris, enregistré à minuit heure de Paris (même
        // convention que la saisie de l'admin)
        expect(apres.paiement?.date_paiement).toEqual(
            instantDuJour(aujourdHui(new Date()), 0),
        );
    });

    it('CA05 — la déclaration est concaténée en tête du commentaire partagé : date, heure, « Technicien », montant, mode et commentaire facultatif [RG10, RG13]', async () => {
        // Avec un commentaire facultatif ; le texte existant est conservé
        const avec = await commencee({
            commentaireTechnicien: '01/12/2026 10:00 — Admin : Client prévenu.',
        });
        await declarer(avec.id, {
            montant: 72.5,
            mode: 'Carte bancaire',
            commentaire: '  Pneu arrière changé en plus.  ',
        }).expect(200);

        const lignes = (await enBase(avec.id)).commentaire_technicien!.split(
            '\n',
        );
        expect(lignes[0]).toMatch(ENTETE_TECHNICIEN);
        expect(lignes[0]).toContain(
            'Intervention déclarée réalisée. Montant encaissé : 72,50 € ; mode : Carte bancaire. Commentaire : Pneu arrière changé en plus.',
        );
        expect(lignes[1]).toBe('01/12/2026 10:00 — Admin : Client prévenu.');

        // Sans commentaire facultatif : la trace s'arrête au mode
        const sans = await commencee();
        await declarer(sans.id, { montant: 0, mode: 'Espèces' }).expect(200);

        const trace = (await enBase(sans.id)).commentaire_technicien!;
        expect(trace).toMatch(ENTETE_TECHNICIEN);
        expect(trace).toMatch(
            /Intervention déclarée réalisée\. Montant encaissé : 0,00 € ; mode : Espèces\.$/,
        );
    });

    it('CA06 — une intervention mise en conflit entre-temps par l’admin est refusée avec un message, et rien n’est modifié [RG11]', async () => {
        const i = await commencee({ commentaireTechnicien: 'Texte existant' });
        // L'admin la met en conflit après que le serveur a lu « Planifiée » :
        // la lecture renvoie l'état d'avant, la base dit déjà En conflit.
        // C'est l'écriture conditionnelle qui doit refuser.
        const repo = t.app.get<IInterventionsRepository>(INTERVENTIONS_REPO);
        const lu = await repo.trouverEtatDeclaration(i.id);
        await t.prisma.intervention.update({
            where: { id: i.id },
            data: { statut: 'EnConflit' },
        });
        const espion = jest
            .spyOn(repo, 'trouverEtatDeclaration')
            .mockResolvedValueOnce(lu);

        const r = await declarer(i.id, {
            montant: 59,
            mode: 'Espèces',
        }).expect(409);
        espion.mockRestore();

        // Même code que la fiche : l'écran revient à la liste avec le message
        expect(r.body).toMatchObject({ code: 'INTERVENTION_NON_PLANIFIEE' });
        expect(typeof (r.body as { message: unknown }).message).toBe('string');
        const apres = await enBase(i.id);
        expect(apres.statut).toBe('EnConflit');
        expect(apres.paiement).toBeNull();
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });

    it('CA07 — si une écriture échoue, rien n’est enregistré : statut, paiement et commentaire sont tout ou rien [RG11]', async () => {
        const i = await commencee({ commentaireTechnicien: 'Texte existant' });
        // Panne provoquée à la toute fin de la transaction : toutes ses
        // écritures ont eu lieu, puis l'exception les annule
        const transaction = (...args: unknown[]) =>
            (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
                ...args,
            );
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (fn: unknown) =>
                transaction(async (tx: unknown) => {
                    await (fn as (tx: unknown) => Promise<unknown>)(tx);
                    throw new Error('Panne simulée');
                }),
            );

        await declarer(i.id, { montant: 59, mode: 'Espèces' }).expect(500);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Planifiee');
        expect(apres.paiement).toBeNull();
        expect(apres.commentaire_technicien).toBe('Texte existant');
    });
});
