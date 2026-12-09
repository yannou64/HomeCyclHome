import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerBlocReserve,
    creerCreneau,
    creerIntervention,
    creerUtilisateur,
    creerZone,
    type UtilisateurDeTest,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
    type JourCalendaire,
} from '../src/shared/domain/jour-travail';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../src/features/intervention/repositories/interventions.repository.interface';

// Annulation ou signalement appliqué, sur PostgreSQL : passage en conflit
// conditionné au statut Planifiée, suppression du bloc (annulation) ou
// créneaux conservés (signalement), trace du motif, le tout en une seule
// transaction. Route : POST …/:id/conflit.

const COMMENTAIRE_EXISTANT = 'Texte existant';
const MOTIF = 'Client injoignable, portail fermé.';
const ACTIONS = ['annulation', 'signalement'] as const;

// « 09/12/2026 14:05 — Technicien : » en tête d'une entrée
const ENTETE = String.raw`\d{2}/\d{2}/\d{4} \d{2}:\d{2} — Technicien : `;

describe("US-02 Mettre l'intervention en conflit 2.0", () => {
    let t: ApplicationDeTest;
    let serveur: Server;
    let moi: { utilisateur: UtilisateurDeTest; cookies: string[] };
    let zoneId: string;

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        const utilisateur = await creerUtilisateur(t.prisma, 'technicien');
        moi = { utilisateur, cookies: await seConnecter(t.app, utilisateur) };
        zoneId = (await creerZone(t.prisma)).id;
    });

    afterAll(async () => {
        await t.app.close();
    });

    const envoyer = (
        id: string,
        action: (typeof ACTIONS)[number],
        motif = MOTIF,
    ) =>
        request(serveur)
            .post(`/api/technicien/interventions/${id}/conflit`)
            .set('Cookie', moi.cookies)
            .send({ action, motif });

    /**
     * Une intervention planifiée du technicien connecté, avec son bloc :
     * déplacement, deux créneaux réservés, déplacement, le `jour` donné à
     * `debut` (minutes d'horloge de Paris). L'heure de début de
     * l'intervention est celle de son premier créneau réservé.
     */
    async function avecBloc(
        jour: JourCalendaire,
        debut: number,
        deplacementAllerPartage = false,
    ) {
        const i = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
            datePrevue: instantDuJour(jour, debut + 30),
            commentaireTechnicien: COMMENTAIRE_EXISTANT,
        });
        const bloc = await creerBlocReserve(t.prisma, {
            technicienId: moi.utilisateur.id,
            zoneId,
            interventionId: i.id,
            jour,
            debut,
            deplacementAllerPartage,
        });
        return { id: i.id, bloc };
    }

    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: { statut: true, commentaire_technicien: true },
        });

    // Tous les créneaux du technicien, dans l'ordre : ce qu'on compare
    // avant et après pour prouver que rien n'a bougé
    const creneaux = () =>
        t.prisma.creneau.findMany({
            where: { technicien_id: moi.utilisateur.id },
            select: {
                id: true,
                date_debut: true,
                statut: true,
                intervention_id: true,
            },
            orderBy: { date_debut: 'asc' },
        });

    const demain = () => ajouterJours(aujourdHui(new Date()), 1);

    it('CA01 — une intervention qui n’est plus Planifiée au moment d’écrire est refusée avec un message, et rien n’est modifié [RG12]', async () => {
        const repo = t.app.get<IInterventionsRepository>(INTERVENTIONS_REPO);

        for (const action of ACTIONS) {
            await viderLaBase(t.prisma);
            const utilisateur = await creerUtilisateur(t.prisma, 'technicien');
            moi = {
                utilisateur,
                cookies: await seConnecter(t.app, utilisateur),
            };
            zoneId = (await creerZone(t.prisma)).id;
            const i = await avecBloc(demain(), 600);

            // Déclarée entre la lecture et l'écriture : le serveur a lu
            // « Planifiée », la base dit déjà Réalisée. C'est l'écriture
            // conditionnelle qui doit refuser.
            const lu = await repo.trouverEtatDeclaration(i.id);
            await t.prisma.intervention.update({
                where: { id: i.id },
                data: { statut: 'Realisee' },
            });
            const avant = await creneaux();
            const espion = jest
                .spyOn(repo, 'trouverEtatDeclaration')
                .mockResolvedValueOnce(lu);

            const r = await envoyer(i.id, action).expect(409);
            espion.mockRestore();

            // Le code que l'écran lit pour revenir à la liste, et un message
            expect(r.body).toMatchObject({
                code: 'INTERVENTION_NON_PLANIFIEE',
            });
            expect(typeof (r.body as { message: unknown }).message).toBe(
                'string',
            );
            // Rien n'est modifié : statut, commentaire, créneaux
            expect(await enBase(i.id)).toEqual({
                statut: 'Realisee',
                commentaire_technicien: COMMENTAIRE_EXISTANT,
            });
            expect(await creneaux()).toEqual(avant);
        }
    });

    it('CA02 — une annulation ou un signalement accepté fait passer l’intervention En conflit, jamais Annulée [RG7]', async () => {
        for (const action of ACTIONS) {
            const i = await avecBloc(
                demain(),
                action === 'annulation' ? 600 : 780,
            );

            const r = await envoyer(i.id, action).expect(200);

            expect(r.body).toEqual({ statut: 'EnConflit' });
            expect((await enBase(i.id)).statut).toBe('EnConflit');
        }
    });

    it('CA03 — une annulation supprime tous les créneaux du bloc, y compris ceux déjà passés [RG8]', async () => {
        // Un bloc d'avant-hier, de 10h00 à 12h00 : entièrement passé
        const jour = ajouterJours(aujourdHui(new Date()), -2);
        const i = await avecBloc(jour, 600);
        // Un créneau Libre juste après le bloc : il n'en fait pas partie
        const voisin = await creerCreneau(t.prisma, {
            technicienId: moi.utilisateur.id,
            zoneId,
            dateDebut: instantDuJour(jour, 720),
        });

        await envoyer(i.id, 'annulation').expect(200);

        // Les quatre créneaux du bloc (deux déplacements, deux réservés)
        // n'existent plus ; le voisin, lui, est intact
        expect(
            await t.prisma.creneau.count({ where: { id: { in: i.bloc } } }),
        ).toBe(0);
        expect(await creneaux()).toEqual([
            {
                id: voisin.id,
                date_debut: instantDuJour(jour, 720),
                statut: 'Libre',
                intervention_id: null,
            },
        ]);
    });

    it('CA04 — une annulation laisse en Déplacement un déplacement partagé avec une intervention encore valide [RG8]', async () => {
        const jour = demain();
        // La voisine : déplacement 8h00, réservés 8h30 et 9h00, déplacement
        // 9h30, qu'elle partage avec l'intervention annulée
        const voisine = await avecBloc(jour, 480);
        // L'annulée : son déplacement aller est celui de 9h30 (partagé),
        // réservés 10h00 et 10h30, déplacement 11h00
        const annulee = await avecBloc(jour, 570, true);
        const partage = voisine.bloc[3];
        const avantVoisine = (await creneaux()).filter((c) =>
            voisine.bloc.includes(c.id),
        );

        await envoyer(annulee.id, 'annulation').expect(200);

        // Le bloc de l'annulée disparaît, sauf le déplacement partagé
        expect(
            await t.prisma.creneau.count({
                where: { id: { in: annulee.bloc } },
            }),
        ).toBe(0);
        // Le déplacement partagé reste Déplacement, et toute la voisine est
        // inchangée
        expect(
            (
                await t.prisma.creneau.findUniqueOrThrow({
                    where: { id: partage },
                })
            ).statut,
        ).toBe('Deplacement');
        expect(await creneaux()).toEqual(avantVoisine);
        expect((await enBase(voisine.id)).statut).toBe('Planifiee');
    });

    it('CA05 — un signalement conserve les créneaux, sans aucun changement [RG9]', async () => {
        await avecBloc(demain(), 480);
        const i = await avecBloc(demain(), 570, true);
        const avant = await creneaux();

        await envoyer(i.id, 'signalement').expect(200);

        expect(await creneaux()).toEqual(avant);
    });

    it('CA06 — l’action appliquée concatène en tête du commentaire partagé la date, l’heure, « Technicien », l’action et le motif [RG10]', async () => {
        const textes = {
            annulation: 'Intervention annulée par le technicien.',
            signalement: 'Problème signalé.',
        };
        for (const action of ACTIONS) {
            const i = await avecBloc(
                demain(),
                action === 'annulation' ? 600 : 780,
            );

            await envoyer(i.id, action).expect(200);

            // La nouvelle entrée en tête, l'ancien commentaire dessous
            expect((await enBase(i.id)).commentaire_technicien).toMatch(
                new RegExp(
                    `^${ENTETE}${textes[action].replace('.', '\\.')} Motif : ${MOTIF.replace('.', '\\.')}\\n${COMMENTAIRE_EXISTANT}$`,
                ),
            );
        }
    });

    it('CA07 — si une écriture échoue, rien n’est enregistré : statut, créneaux et commentaire sont tout ou rien [RG12]', async () => {
        const i = await avecBloc(demain(), 600);
        const avant = await creneaux();
        // Panne provoquée à la toute fin de la transaction : toutes ses
        // écritures ont eu lieu (statut, suppression du bloc, trace), puis
        // l'exception les annule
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

        await envoyer(i.id, 'annulation').expect(500);
        espion.mockRestore();

        expect(await enBase(i.id)).toEqual({
            statut: 'Planifiee',
            commentaire_technicien: COMMENTAIRE_EXISTANT,
        });
        expect(await creneaux()).toEqual(avant);
    });
});
