import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerAdresseDe,
    creerBlocReserve,
    creerCreneau,
    creerCycle,
    creerForfait,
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

// Confirmation de la réservation, sur PostgreSQL : propriété du cycle et de
// l'adresse, données écrites, transaction, écriture conditionnelle et
// concurrence. La logique des gardes est testée en unitaire :
// confirmer-reservation.use-case.spec.ts.

const URL = '/api/interventions';

describe('US-04 Confirmer la réservation 2.0', () => {
    let t: ApplicationDeTest;
    let serveur: Server;

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        t.email.sendInterventionConfirmationEmail.mockReset();
        t.email.sendInterventionConfirmationEmail.mockResolvedValue(undefined);
    });

    afterAll(async () => {
        await t.app.close();
    });

    // Le lendemain, dans la période proposée (RG4)
    const demain = (): JourCalendaire => ajouterJours(aujourdHui(), 1);
    // Minutes d'horloge à Paris : 510 = 8h30
    const le = (minutes: number) => instantDuJour(demain(), minutes);

    type Planning = {
        zoneId: string;
        forfaitId: string;
        prixId: string;
        technicienId: string;
        creneaux: Map<number, string>; // minutes → id du créneau
    };

    // Une zone, un forfait de 60 min et un technicien qui a des créneaux
    // libres le lendemain, de `debut` à `fin` exclue (minutes de Paris)
    async function planifier(debut = 480, fin = 600): Promise<Planning> {
        const zone = await creerZone(t.prisma);
        const forfait = await creerForfait(t.prisma, { dureeMinutes: 60 });
        const technicien = await creerUtilisateur(t.prisma, 'technicien');
        const creneaux = new Map<number, string>();
        for (let m = debut; m < fin; m += 30) {
            const c = await creerCreneau(t.prisma, {
                technicienId: technicien.id,
                zoneId: zone.id,
                dateDebut: le(m),
            });
            creneaux.set(m, c.id);
        }
        return {
            zoneId: zone.id,
            forfaitId: forfait.id,
            prixId: forfait.prixId!,
            technicienId: technicien.id,
            creneaux,
        };
    }

    type Client = {
        utilisateur: UtilisateurDeTest;
        cookies: string[];
        cycleId: string;
        adresseId: string;
    };

    // Un client connecté, avec un cycle et une adresse (dans la zone de test)
    async function client(): Promise<Client> {
        const utilisateur = await creerUtilisateur(t.prisma, 'client');
        const cookies = await seConnecter(t.app, utilisateur);
        const cycle = await creerCycle(t.prisma, utilisateur.id);
        const { adresseId } = await creerAdresseDe(t.prisma, utilisateur.id);
        return { utilisateur, cookies, cycleId: cycle.id, adresseId };
    }

    // Corps d'une confirmation à 8h30 avec le cycle et l'adresse du client
    const corps = (c: Client, p: Planning, surcharge: object = {}) => ({
        adresse: { source: 'saved', adresseId: c.adresseId },
        cycle: { source: 'existing', cycleId: c.cycleId },
        forfaitId: p.forfaitId,
        debut: le(510).toISOString(),
        ...surcharge,
    });

    const confirmer = (c: Client, body: object) =>
        request(serveur).post(URL).set('Cookie', c.cookies).send(body);

    // Adresse issue de l'autocomplétion, dans la zone de test
    const adresseAutocompletee = (googlePlaceId: string) => ({
        source: 'autocomplete',
        rue: 'Rue Garibaldi',
        codePostal: '69003',
        ville: 'Lyon',
        latitude: 45.7578,
        longitude: 4.8487,
        googlePlaceId,
    });

    it('CA03 — une confirmation sans commentaire ni photo est acceptée : ils sont facultatifs [RG21]', async () => {
        const p = await planifier();
        const c = await client();

        const reponse = await confirmer(c, corps(c, p)).expect(201);

        const intervention = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: (reponse.body as { id: string }).id },
            include: { photos: true },
        });
        expect(intervention.commentaire_client).toBeNull();
        expect(intervention.photos).toHaveLength(0);
    });

    it('CA04 — des photos qui dépassent les limites de nombre ou de taille déjà en place sont refusées [RG21]', async () => {
        const p = await planifier();
        const c = await client();
        const { id } = (await confirmer(c, corps(c, p)).expect(201)).body as {
            id: string;
        };
        const photos = `${URL}/${id}/photos`;
        const jpeg = { filename: 'velo.jpg', contentType: 'image/jpeg' };

        // Nombre : 5 photos au plus par intervention
        let envoi = request(serveur).post(photos).set('Cookie', c.cookies);
        for (let i = 0; i < 6; i++) {
            envoi = envoi.attach('photos', Buffer.from('jpeg'), jpeg);
        }
        await envoi.expect(400);

        // Taille : 30 Mo au plus par photo
        await request(serveur)
            .post(photos)
            .set('Cookie', c.cookies)
            .attach('photos', Buffer.alloc(30 * 1024 * 1024 + 1), jpeg)
            .expect(413);

        expect(t.stockage.uploadFile).not.toHaveBeenCalled();
        expect(await t.prisma.photo.count()).toBe(0);
    });

    it('CA05 — une confirmation sans session est refusée [RG1]', async () => {
        const p = await planifier();
        const c = await client();

        await request(serveur).post(URL).send(corps(c, p)).expect(401);

        expect(await t.prisma.intervention.count()).toBe(0);
    });

    it('CA12 — un cycle existant doit appartenir au client ; un cycle nouveau est créé à la volée, marque et type requis [RG21]', async () => {
        const p = await planifier();
        const c = await client();
        const autre = await client();

        // Le cycle d'un autre client : refusé, comme s'il n'existait pas
        await confirmer(
            c,
            corps(c, p, {
                cycle: { source: 'existing', cycleId: autre.cycleId },
            }),
        ).expect(404);

        // Un cycle nouveau sans type : refusé par la validation
        const cycleExistant = await t.prisma.cycle.findUniqueOrThrow({
            where: { id: c.cycleId },
        });
        await confirmer(
            c,
            corps(c, p, {
                cycle: { source: 'new', marqueId: cycleExistant.marque_id },
            }),
        ).expect(400);

        // Un cycle nouveau, marque et type fournis : créé pour ce client
        const reponse = await confirmer(
            c,
            corps(c, p, {
                cycle: {
                    source: 'new',
                    marqueId: cycleExistant.marque_id,
                    typeCycleId: cycleExistant.type_cycle_id,
                },
            }),
        ).expect(201);

        const intervention = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: (reponse.body as { id: string }).id },
            include: { cycle: true },
        });
        expect(intervention.cycle.id).not.toBe(c.cycleId);
        expect(intervention.cycle.utilisateur_id).toBe(c.utilisateur.id);
        expect(intervention.cycle.marque_id).toBe(cycleExistant.marque_id);
        expect(intervention.cycle.type_cycle_id).toBe(
            cycleExistant.type_cycle_id,
        );
    });

    it('CA13 — une adresse enregistrée doit appartenir au client ; une adresse issue de l’autocomplétion est créée ou retrouvée [RG21]', async () => {
        const p = await planifier();
        const c = await client();
        const autre = await client();

        // L'adresse d'un autre client : refusée, comme si elle n'existait pas
        await confirmer(
            c,
            corps(c, p, {
                adresse: { source: 'saved', adresseId: autre.adresseId },
            }),
        ).expect(404);

        // Une adresse autocomplétée déjà connue (même google_place_id) : elle
        // est retrouvée, pas dupliquée, et reliée au client
        const connue = await t.prisma.adresse.findUniqueOrThrow({
            where: { id: autre.adresseId },
        });
        const reponse = await confirmer(
            c,
            corps(c, p, {
                adresse: adresseAutocompletee(connue.google_place_id),
            }),
        ).expect(201);

        const intervention = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: (reponse.body as { id: string }).id },
        });
        expect(intervention.adresse_id).toBe(connue.id);
        expect(
            await t.prisma.adresse.count({
                where: { google_place_id: connue.google_place_id },
            }),
        ).toBe(1);
        expect(
            await t.prisma.peutSeSituer.count({
                where: {
                    utilisateur_id: c.utilisateur.id,
                    adresse_id: connue.id,
                },
            }),
        ).toBe(1);
    });

    it('CA15 — une réservation acceptée naît Planifiée, avec le prix actif, la durée, le technicien, la date et l’heure figés [RG24]', async () => {
        const p = await planifier();
        const c = await client();

        const reponse = await confirmer(
            c,
            corps(c, p, { commentaire: 'Code 1234' }),
        ).expect(201);

        const intervention = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: (reponse.body as { id: string }).id },
        });
        expect(intervention).toMatchObject({
            statut: 'Planifiee',
            client_id: c.utilisateur.id,
            technicien_id: p.technicienId,
            historique_prix_forfait_id: p.prixId,
            duree_minutes_snapshot: 60,
            date_prevue: le(510),
            cycle_id: c.cycleId,
            adresse_id: c.adresseId,
            commentaire_client: 'Code 1234',
        });
    });

    it('CA16 — les créneaux d’intervention passent Intervention réservée et lui sont liés, les déplacements libres passent Déplacement, les déplacements déjà posés sont conservés [RG23]', async () => {
        // Une intervention voisine occupe 8h00 (déplacement), 8h30 et 9h00,
        // 9h30 (déplacement) ; de 10h00 à 12h00 tout est libre.
        const p = await planifier(600, 720);
        const voisine = await creerIntervention(t.prisma, {
            technicienId: p.technicienId,
        });
        const [, , , deplacementPose] = await creerBlocReserve(t.prisma, {
            technicienId: p.technicienId,
            zoneId: p.zoneId,
            interventionId: voisine.id,
            jour: demain(),
            debut: 480,
        });
        const c = await client();

        // 10h00 : le bloc réutilise le déplacement de 9h30 (RG10)
        const reponse = await confirmer(
            c,
            corps(c, p, { debut: le(600).toISOString() }),
        ).expect(201);
        const id = (reponse.body as { id: string }).id;

        const etat = async (creneauId: string) =>
            t.prisma.creneau.findUniqueOrThrow({
                where: { id: creneauId },
                select: { statut: true, intervention_id: true },
            });
        // Déplacement déjà posé : conservé, toujours sans lien
        expect(await etat(deplacementPose)).toEqual({
            statut: 'Deplacement',
            intervention_id: null,
        });
        // 10h00 et 10h30 : réservés et liés à la nouvelle intervention
        for (const m of [600, 630]) {
            expect(await etat(p.creneaux.get(m)!)).toEqual({
                statut: 'InterventionReservee',
                intervention_id: id,
            });
        }
        // 11h00 : déplacement retour, libre consommé, sans lien
        expect(await etat(p.creneaux.get(660)!)).toEqual({
            statut: 'Deplacement',
            intervention_id: null,
        });
        // 11h30 : hors du bloc, toujours libre
        expect((await etat(p.creneaux.get(690)!)).statut).toBe('Libre');
    });

    it('CA17 — deux clients confirment le même bloc au même moment : un seul réussit, l’autre reçoit « Cet horaire n’est plus disponible » [RG23]', async () => {
        const p = await planifier();
        const c1 = await client();
        const c2 = await client();

        const reponses = await Promise.all([
            confirmer(c1, corps(c1, p)),
            confirmer(c2, corps(c2, p)),
        ]);

        const statuts = reponses.map((r) => r.status).sort();
        expect(statuts).toEqual([201, 409]);
        const refus = reponses.find((r) => r.status === 409)!;
        expect((refus.body as { message: string }).message).toBe(
            "Cet horaire n'est plus disponible",
        );
        expect(await t.prisma.intervention.count()).toBe(1);
        // Les 2 créneaux réservés le sont pour la seule intervention écrite
        const reserves = await t.prisma.creneau.findMany({
            where: { statut: 'InterventionReservee' },
            select: { intervention_id: true },
        });
        expect(reserves).toHaveLength(2);
        expect(new Set(reserves.map((r) => r.intervention_id)).size).toBe(1);
    });

    it('CA18 — une écriture qui échoue n’enregistre rien : c’est tout ou rien [RG23]', async () => {
        const p = await planifier();
        const c = await client();
        const cycleExistant = await t.prisma.cycle.findUniqueOrThrow({
            where: { id: c.cycleId },
        });

        // Juste avant la transaction, le déplacement retour (9h30) est pris :
        // l'écriture échoue après la création du cycle, de l'adresse, de
        // l'intervention et la réservation des créneaux 8h30 et 9h00.
        // mockImplementationOnce ne sert qu'une fois : le second appel, fait
        // depuis l'espion, retombe sur la vraie $transaction.
        const transaction = (...args: unknown[]) =>
            (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
                ...args,
            );
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (...args: unknown[]) => {
                await t.prisma.creneau.update({
                    where: { id: p.creneaux.get(570)! },
                    data: { statut: 'InterventionReservee' },
                });
                return transaction(...args);
            });

        await confirmer(
            c,
            corps(c, p, {
                cycle: {
                    source: 'new',
                    marqueId: cycleExistant.marque_id,
                    typeCycleId: cycleExistant.type_cycle_id,
                },
                adresse: adresseAutocompletee('place-tout-ou-rien'),
            }),
        ).expect(409);
        espion.mockRestore();

        // Rien n'est resté : ni intervention, ni cycle, ni adresse, ni créneau
        expect(await t.prisma.intervention.count()).toBe(0);
        expect(
            await t.prisma.cycle.count({
                where: { utilisateur_id: c.utilisateur.id },
            }),
        ).toBe(1);
        expect(
            await t.prisma.adresse.count({
                where: { google_place_id: 'place-tout-ou-rien' },
            }),
        ).toBe(0);
        for (const m of [480, 510, 540]) {
            const creneau = await t.prisma.creneau.findUniqueOrThrow({
                where: { id: p.creneaux.get(m)! },
            });
            expect(creneau.statut).toBe('Libre');
            expect(creneau.intervention_id).toBeNull();
        }
    });

    it('CA20 — un échec d’envoi de l’e-mail est écrit dans le commentaire partagé de l’intervention, visible par l’admin [RG25]', async () => {
        const p = await planifier();
        const c = await client();
        t.email.sendInterventionConfirmationEmail.mockRejectedValueOnce(
            new Error('SMTP indisponible'),
        );

        const reponse = await confirmer(c, corps(c, p)).expect(201);

        const intervention = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: (reponse.body as { id: string }).id },
        });
        expect(intervention.commentaire_technicien).toMatch(
            /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Système : .*e-mail de confirmation/,
        );
    });
});
