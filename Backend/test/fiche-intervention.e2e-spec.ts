import type { Server } from 'http';
import { randomUUID } from 'crypto';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerBlocReserve,
    creerIntervention,
    creerPaiement,
    creerPhoto,
    creerUtilisateur,
    creerZone,
    type OptionsIntervention,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';

// Fiche d'une intervention pour l'admin, sur PostgreSQL : droits d'accès de
// bout en bout, contenu lu en base, journée réduite et « plus de créneau »
// (calculés par l'API, écart du 07/12/2026), ajout au commentaire partagé.
// Le marqueur d'écart (CA08) et les actions de CA13 à CA16 sont testés en
// unitaire (get-admin-intervention-detail.use-case.spec.ts).

type Creneau = { id: string; debut: number; statut: string };
type Fiche = {
    id: string;
    statut: string;
    client: Record<string, unknown>;
    forfaitNom: string;
    cycle: { marque: string; type: string };
    commentaireClient: string | null;
    photosClient: { id: string; url: string }[];
    photosTechnicien: { id: string; url: string }[];
    planning: {
        plusDeCreneau: boolean;
        journee: { date: string; creneaux: Creneau[] } | null;
    };
    prixFige: number;
    paiement: {
        montantEncaisse: number;
        dateEncaissement: string;
        modePaiement: string;
    } | null;
    commentairePartage: string | null;
    actions: string[];
};

// Un jour de Paris, et la minute de début d'un bloc (8h00 = 480). La première
// demi-heure du bloc est le déplacement : l'intervention commence 30 min après.
const JOUR = '2027-03-10';
const debutIntervention = (debutBloc: number) =>
    instantDuJour(JOUR, debutBloc + 30);

// Une entrée du commentaire partagé : « JJ/MM/AAAA HH:MM — Auteur : texte »
const ENTREE_ADMIN = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Admin : /;

describe("US-02 Consulter la fiche d'une intervention 2.0", () => {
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

    const fiche = (id: string, cookies = cookiesAdmin) =>
        request(serveur)
            .get(`/api/admin/interventions/${id}`)
            .set('Cookie', cookies);

    const commenter = (id: string, texte: string) =>
        request(serveur)
            .post(`/api/admin/interventions/${id}/commentaires`)
            .set('Cookie', cookiesAdmin)
            .send({ texte });

    const commentaireEnBase = async (id: string) =>
        (
            await t.prisma.intervention.findUniqueOrThrow({
                where: { id },
                select: { commentaire_technicien: true },
            })
        ).commentaire_technicien;

    // Une intervention et son bloc réservé (déplacement, 2 créneaux, déplacement)
    async function avecBloc(debutBloc: number, options: OptionsIntervention) {
        const zone = await creerZone(t.prisma);
        const i = await creerIntervention(t.prisma, {
            ...options,
            datePrevue: debutIntervention(debutBloc),
        });
        const creneaux = await creerBlocReserve(t.prisma, {
            technicienId: i.technicienId,
            zoneId: zone.id,
            interventionId: i.id,
            jour: JOUR,
            debut: debutBloc,
        });
        return { ...i, creneaux };
    }

    it("CA01 — un utilisateur sans le rôle admin n'accède pas à la fiche ; une intervention inexistante renvoie « introuvable » [RG1, RG13]", async () => {
        const i = await creerIntervention(t.prisma);
        const client = await creerUtilisateur(t.prisma, 'client');
        const technicien = await creerUtilisateur(t.prisma, 'technicien');

        await request(serveur)
            .get(`/api/admin/interventions/${i.id}`)
            .expect(401);
        await fiche(i.id, await seConnecter(t.app, client)).expect(403);
        await fiche(i.id, await seConnecter(t.app, technicien)).expect(403);
        // L'admin voit toutes les interventions, sans restriction (RG1)
        await fiche(i.id).expect(200);

        const reponse = await fiche(randomUUID()).expect(404);
        expect((reponse.body as { message: string }).message).toMatch(
            /introuvable/i,
        );
    });

    it('CA02 — le bloc client montre le nom, le téléphone, l’e-mail, le forfait, le cycle (marque et type), le commentaire et les photos du client [RG10]', async () => {
        const i = await creerIntervention(t.prisma, {
            commentaireClient: 'Le vélo est dans la cour',
        });
        const photo = await creerPhoto(t.prisma, i.id, 'client');
        // Une photo du technicien n'est pas une photo du client
        await creerPhoto(t.prisma, i.id, 'technicien');
        const client = await t.prisma.utilisateur.findUniqueOrThrow({
            where: { id: i.clientId },
        });
        const cycle = await t.prisma.cycle.findUniqueOrThrow({
            where: { id: i.cycleId },
            include: { marque: true, type_cycle: true },
        });

        const f = (await fiche(i.id).expect(200)).body as Fiche;

        expect(f.client).toEqual({
            prenom: client.prenom,
            nom: client.nom,
            telephone: client.telephone,
            email: client.email,
        });
        expect(f.forfaitNom).toMatch(/^Forfait /);
        expect(f.cycle).toEqual(
            expect.objectContaining({
                marque: cycle.marque.libelle,
                type: cycle.type_cycle.libelle,
            }),
        );
        expect(f.commentaireClient).toBe('Le vélo est dans la cour');
        expect(f.photosClient).toEqual([{ id: photo.id, url: photo.url }]);
    });

    it("CA04 — la journée du technicien ne montre que l'intervention consultée, sans ses autres interventions du jour [RG10]", async () => {
        const technicienId = (await creerUtilisateur(t.prisma, 'technicien'))
            .id;
        const consultee = await avecBloc(8 * 60, { technicienId });
        const autre = await avecBloc(14 * 60, { technicienId });

        const f = (await fiche(consultee.id).expect(200)).body as Fiche;

        // Le bloc de l'intervention : déplacement, 2 créneaux, déplacement
        expect(f.planning.journee?.date).toBe(JOUR);
        expect(f.planning.journee?.creneaux.map((c) => c.id)).toEqual(
            consultee.creneaux,
        );
        expect(f.planning.journee?.creneaux.map((c) => c.statut)).toEqual([
            'Deplacement',
            'InterventionReservee',
            'InterventionReservee',
            'Deplacement',
        ]);
        for (const id of autre.creneaux) {
            expect(f.planning.journee?.creneaux.map((c) => c.id)).not.toContain(
                id,
            );
        }
    });

    it('CA05 — une intervention en conflit sans créneau indique « plus de créneau » ; en conflit avec créneaux, elle affiche la journée [RG11]', async () => {
        const sansCreneau = await creerIntervention(t.prisma, {
            statut: 'EnConflit',
        });
        const avecCreneaux = await avecBloc(8 * 60, { statut: 'EnConflit' });

        const f1 = (await fiche(sansCreneau.id).expect(200)).body as Fiche;
        const f2 = (await fiche(avecCreneaux.id).expect(200)).body as Fiche;

        expect(f1.planning).toEqual(
            expect.objectContaining({ plusDeCreneau: true, journee: null }),
        );
        expect(f2.planning.plusDeCreneau).toBe(false);
        expect(f2.planning.journee?.creneaux.map((c) => c.id)).toEqual(
            avecCreneaux.creneaux,
        );
    });

    it('CA06 — une intervention annulée indique « plus de créneau » [RG11]', async () => {
        // Une annulation libère les créneaux : l'intervention n'en a plus
        const annulee = await creerIntervention(t.prisma, {
            statut: 'Annulee',
        });

        const f = (await fiche(annulee.id).expect(200)).body as Fiche;

        expect(f.planning).toEqual(
            expect.objectContaining({ plusDeCreneau: true, journee: null }),
        );
    });

    it("CA07 — le bloc paiement montre le prix figé, le montant encaissé, la date d'encaissement et le mode de paiement ; il est vide tant que rien n'a été déclaré [RG10]", async () => {
        const declaree = await creerIntervention(t.prisma, {
            statut: 'Realisee',
        });
        const encaissement = new Date('2027-03-10T15:00:00.000Z');
        await creerPaiement(t.prisma, declaree.id, {
            montant: 55,
            date: encaissement,
            mode: 'Espèces',
        });
        const nonDeclaree = await creerIntervention(t.prisma);

        const f1 = (await fiche(declaree.id).expect(200)).body as Fiche;
        const f2 = (await fiche(nonDeclaree.id).expect(200)).body as Fiche;

        // Le prix figé est celui de la réservation (59 € dans la fabrique)
        expect(f1.prixFige).toBe(59);
        expect(f1.paiement).toEqual({
            montantEncaisse: 55,
            dateEncaissement: encaissement.toISOString(),
            modePaiement: 'Espèces',
        });
        expect(f2.prixFige).toBe(59);
        expect(f2.paiement).toBeNull();
    });

    it('CA09 — le commentaire partagé apparaît en entier, chaque ajout précédé de sa date, son heure et son auteur, le plus récent en tête [RG10]', async () => {
        const commentaire = [
            '10/03/2027 16:05 — Système : Planning du technicien libéré.',
            '10/03/2027 11:20 — Admin : Client prévenu par téléphone.',
            '09/03/2027 18:40 — Technicien : Pièce à commander.',
        ].join('\n');
        const i = await creerIntervention(t.prisma, {
            commentaireTechnicien: commentaire,
        });

        const f = (await fiche(i.id).expect(200)).body as Fiche;

        expect(f.commentairePartage).toBe(commentaire);
    });

    it('CA10 — le commentaire de l’admin est concaténé en tête du champ, précédé de la date, de l’heure et de « Admin » [RG14]', async () => {
        const ancien = '10/03/2027 16:05 — Système : Planning libéré.';
        const i = await creerIntervention(t.prisma, {
            commentaireTechnicien: ancien,
        });

        const reponse = await commenter(i.id, 'Client rappelé').expect(201);

        const enBase = await commentaireEnBase(i.id);
        const [premiere, ...reste] = (enBase ?? '').split('\n');
        expect(premiere).toMatch(ENTREE_ADMIN);
        expect(premiere.endsWith('Admin : Client rappelé')).toBe(true);
        expect(reste.join('\n')).toBe(ancien);
        // La réponse renvoie le commentaire à jour, pour l'afficher
        expect(
            (reponse.body as { commentairePartage: string }).commentairePartage,
        ).toBe(enBase);
    });

    it('CA11 — le texte déjà présent est conservé tel quel : il n’est jamais réécrit ni effacé [RG14]', async () => {
        const ancien = [
            '10/03/2027 16:05 — Système : Planning libéré.',
            '09/03/2027 18:40 — Technicien : Pièce à commander.',
        ].join('\n');
        const i = await creerIntervention(t.prisma, {
            commentaireTechnicien: ancien,
        });

        await commenter(i.id, 'Premier ajout').expect(201);
        await commenter(i.id, 'Second ajout').expect(201);

        const lignes = ((await commentaireEnBase(i.id)) ?? '').split('\n');
        // Deux entrées en tête, la plus récente d'abord, puis l'ancien texte
        // à l'identique
        expect(lignes).toHaveLength(4);
        expect(lignes[0]).toMatch(/Admin : Second ajout$/);
        expect(lignes[1]).toMatch(/Admin : Premier ajout$/);
        expect(lignes.slice(2).join('\n')).toBe(ancien);
    });

    it('CA12 — un commentaire vide est refusé [RG14]', async () => {
        const ancien = '10/03/2027 16:05 — Système : Planning libéré.';
        const i = await creerIntervention(t.prisma, {
            commentaireTechnicien: ancien,
        });

        // Vide, ou fait seulement d'espaces (écart du 07/12/2026)
        await commenter(i.id, '').expect(400);
        await commenter(i.id, '   \n  ').expect(400);

        expect(await commentaireEnBase(i.id)).toBe(ancien);
    });

    it("CA17 — une intervention annulée ne propose aucune action, hormis l'ajout d'un commentaire [RG12, RG14]", async () => {
        const annulee = await creerIntervention(t.prisma, {
            statut: 'Annulee',
        });

        const f = (await fiche(annulee.id).expect(200)).body as Fiche;
        expect(f.actions).toEqual([]);

        // L'ajout d'un commentaire reste accepté sur une annulée
        await commenter(annulee.id, 'Client remboursé').expect(201);
        expect(await commentaireEnBase(annulee.id)).toMatch(
            /Admin : Client remboursé$/,
        );
    });

    it('CA19 — une intervention clôturée montre sa date de clôture dans le bloc paiement [RG10]', async () => {
        // Clôturée le 03/11/2026, à minuit heure de Paris (date posée par
        // « Contrôler le paiement et clôturer »)
        const cloture = instantDuJour('2026-11-03', 0);
        const cloturee = await creerIntervention(t.prisma, {
            statut: 'Realisee',
            dateCloture: cloture,
        });
        await creerPaiement(t.prisma, cloturee.id);
        // Non clôturée : pas de date
        const ouverte = await creerIntervention(t.prisma, {
            statut: 'Realisee',
        });
        await creerPaiement(t.prisma, ouverte.id);

        const lue = (await fiche(cloturee.id).expect(200)).body as {
            cloturee: boolean;
            dateCloture: string | null;
        };
        expect(lue.cloturee).toBe(true);
        expect(lue.dateCloture).toBe(cloture.toISOString());
        expect(
            (
                (await fiche(ouverte.id).expect(200)).body as {
                    dateCloture: string | null;
                }
            ).dateCloture,
        ).toBeNull();
    });

    it('CA20 — les photos jointes par le technicien sont renvoyées, séparées de celles du client [RG10]', async () => {
        const i = await creerIntervention(t.prisma, { statut: 'Realisee' });
        // Créées l'une après l'autre : la fiche les rend dans cet ordre
        const photoClient = await creerPhoto(t.prisma, i.id, 'client');
        const tech1 = await creerPhoto(t.prisma, i.id, 'technicien');
        const tech2 = await creerPhoto(t.prisma, i.id, 'technicien');

        const f = (await fiche(i.id).expect(200)).body as Fiche;

        // Chaque photo dans sa liste, et seulement dans la sienne
        expect(f.photosTechnicien).toEqual([
            { id: tech1.id, url: tech1.url },
            { id: tech2.id, url: tech2.url },
        ]);
        expect(f.photosClient).toEqual([
            { id: photoClient.id, url: photoClient.url },
        ]);
    });
});
