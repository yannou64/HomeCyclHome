import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerAdresseDe,
    creerCreneau,
    creerCycle,
    creerForfait,
    creerIntervention,
    creerPhoto,
    creerUtilisateur,
    creerZone,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
    type JourCalendaire,
} from '../src/shared/domain/jour-travail';

// Confirmation d'une intervention créée par l'admin pour un client, sur
// PostgreSQL : droits d'accès de bout en bout, filtre des interventions
// planifiées, données écrites, transaction, écriture conditionnelle,
// concurrence et traces dans le commentaire partagé. La logique des gardes
// est testée en unitaire : creer-intervention-pour-client.use-case.spec.ts.

const URL = '/api/admin/interventions';

describe("US-03 Confirmer l'intervention pour le client 2.0", () => {
    let t: ApplicationDeTest;
    let serveur: Server;
    let cookiesAdmin: string[];

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        t.email.sendInterventionConfirmationEmail.mockReset();
        t.email.sendInterventionConfirmationEmail.mockResolvedValue(undefined);
        cookiesAdmin = await seConnecter(
            t.app,
            await creerUtilisateur(t.prisma, 'admin'),
        );
    });

    afterAll(async () => {
        await t.app.close();
    });

    // Le lendemain, dans la période ; minutes d'horloge à Paris (510 = 8h30)
    const demain = (): JourCalendaire => ajouterJours(aujourdHui(), 1);
    const le = (minutes: number) => instantDuJour(demain(), minutes);

    type Planning = {
        forfaitId: string;
        prixId: string;
        technicienId: string;
        creneaux: Map<number, string>; // minutes → id du créneau
    };

    // Une zone, un forfait de 60 min et un technicien qui a des créneaux
    // libres le lendemain de 8h00 à 10h00 (le bloc de 8h30 : déplacement
    // 8h00, intervention 8h30 et 9h00, déplacement 9h30)
    async function planifier(): Promise<Planning> {
        const zone = await creerZone(t.prisma);
        const forfait = await creerForfait(t.prisma, { dureeMinutes: 60 });
        const technicien = await creerUtilisateur(t.prisma, 'technicien');
        const creneaux = new Map<number, string>();
        for (let m = 480; m < 600; m += 30) {
            const c = await creerCreneau(t.prisma, {
                technicienId: technicien.id,
                zoneId: zone.id,
                dateDebut: le(m),
            });
            creneaux.set(m, c.id);
        }
        return {
            forfaitId: forfait.id,
            prixId: forfait.prixId!,
            technicienId: technicien.id,
            creneaux,
        };
    }

    type Client = { id: string; cycleId: string; adresseId: string };

    // Un client avec un cycle et une adresse (dans la zone de test)
    async function client(): Promise<Client> {
        const utilisateur = await creerUtilisateur(t.prisma, 'client');
        const cycle = await creerCycle(t.prisma, utilisateur.id);
        const { adresseId } = await creerAdresseDe(t.prisma, utilisateur.id);
        return { id: utilisateur.id, cycleId: cycle.id, adresseId };
    }

    // Corps d'une création le lendemain à 8h30
    const corps = (c: Client, p: Planning, surcharge: object = {}) => ({
        clientId: c.id,
        adresseId: c.adresseId,
        cycleId: c.cycleId,
        forfaitId: p.forfaitId,
        debut: le(510).toISOString(),
        ...surcharge,
    });

    const creer = (body: object, cookies = cookiesAdmin) =>
        request(serveur).post(URL).set('Cookie', cookies).send(body);

    // Une intervention en conflit du client, à la même heure que la nouvelle
    const conflitDe = (clientId: string) =>
        creerIntervention(t.prisma, {
            statut: 'EnConflit',
            clientId,
            datePrevue: le(510),
        });

    // Remplace la prochaine transaction par : prendre le créneau donné, puis
    // la vraie transaction. Simule une réservation arrivée entre la lecture
    // du use case et son écriture.
    function prendreAvantLaTransaction(creneauId: string) {
        const transaction = (...args: unknown[]) =>
            (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
                ...args,
            );
        return jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (...args: unknown[]) => {
                await t.prisma.creneau.update({
                    where: { id: creneauId },
                    data: { statut: 'InterventionReservee' },
                });
                return transaction(...args);
            });
    }

    it('CA02 — refuse la confirmation sans le rôle admin [RG1]', async () => {
        const p = await planifier();
        const c = await client();

        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            await creer(corps(c, p), cookies).expect(403);
        }
        expect(await t.prisma.intervention.count()).toBe(0);
    });

    it("CA05 — l'ancienne intervention En conflit sur le même horaire ne compte pas comme un chevauchement [RG9]", async () => {
        const p = await planifier();
        const c = await client();
        const ancienne = await conflitDe(c.id);

        await creer(
            corps(c, p, { interventionEnConflitId: ancienne.id }),
        ).expect(201);
    });

    it("CA10 — l'intervention naît Planifiée, avec le prix actif, la durée, le technicien, la date et l'heure figés [RG10, RG12]", async () => {
        const p = await planifier();
        const c = await client();

        const r = await creer(corps(c, p)).expect(201);

        const ecrite = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: (r.body as { id: string }).id },
        });
        expect(ecrite).toMatchObject({
            statut: 'Planifiee',
            client_id: c.id,
            cycle_id: c.cycleId,
            adresse_id: c.adresseId,
            historique_prix_forfait_id: p.prixId,
            duree_minutes_snapshot: 60,
            technicien_id: p.technicienId,
            date_prevue: le(510),
        });
    });

    it("CA11 — ne réserve les créneaux que s'ils sont encore libres ; s'il en manque un, la transaction est annulée [RG11]", async () => {
        const p = await planifier();
        const c = await client();

        // Le créneau d'intervention de 9h00 est pris juste avant l'écriture
        const espion = prendreAvantLaTransaction(p.creneaux.get(540)!);
        const r = await creer(corps(c, p)).expect(409);
        espion.mockRestore();

        expect((r.body as { code: string }).code).toBe('HORAIRE_INDISPONIBLE');
        expect(await t.prisma.intervention.count()).toBe(0);
        // Les autres créneaux du bloc sont restés libres
        for (const m of [480, 510, 570]) {
            const creneau = await t.prisma.creneau.findUniqueOrThrow({
                where: { id: p.creneaux.get(m)! },
            });
            expect(creneau.statut).toBe('Libre');
        }
    });

    it('CA12 — deux réservations simultanées du même bloc : une seule réussit [RG11]', async () => {
        const p = await planifier();
        const c1 = await client();
        const c2 = await client();

        const reponses = await Promise.all([
            creer(corps(c1, p)),
            creer(corps(c2, p)),
        ]);

        expect(reponses.map((r) => r.status).sort()).toEqual([201, 409]);
        expect(await t.prisma.intervention.count()).toBe(1);
        const reserves = await t.prisma.creneau.findMany({
            where: { statut: 'InterventionReservee' },
            select: { intervention_id: true },
        });
        expect(reserves).toHaveLength(2);
        expect(new Set(reserves.map((r) => r.intervention_id)).size).toBe(1);
    });

    it("CA13 — écrit « créée par l'admin » dans le commentaire partagé de la nouvelle intervention [RG13]", async () => {
        const p = await planifier();
        const c = await client();

        const r = await creer(corps(c, p)).expect(201);

        const ecrite = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: (r.body as { id: string }).id },
        });
        expect(ecrite.commentaire_technicien).toMatch(
            /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Système : Intervention créée par l'admin\.$/,
        );
    });

    it('CA14 — depuis un conflit, écrit « nouvelle intervention créée pour », la date et l’heure, dans le commentaire de l’ancienne [RG13]', async () => {
        const p = await planifier();
        const c = await client();
        const ancienne = await conflitDe(c.id);
        const [annee, mois, jour] = demain().split('-');

        await creer(
            corps(c, p, { interventionEnConflitId: ancienne.id }),
        ).expect(201);

        const relue = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: ancienne.id },
        });
        expect(relue.commentaire_technicien).toContain(
            `— Système : Nouvelle intervention créée pour le ${jour}/${mois}/${annee} à 08:30.`,
        );

        // Écart du 10/12/2026 : l'intervention d'un autre client est refusée,
        // et rien n'est écrit
        const autre = await conflitDe((await client()).id);
        await creer(corps(c, p, { interventionEnConflitId: autre.id })).expect(
            400,
        );
        const intacte = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: autre.id },
        });
        expect(intacte.commentaire_technicien).toBeNull();
    });

    it("CA15 — depuis un conflit, les photos de l'ancienne intervention ne sont pas recopiées [RG16]", async () => {
        const p = await planifier();
        const c = await client();
        const ancienne = await conflitDe(c.id);
        await creerPhoto(t.prisma, ancienne.id, 'client');
        await creerPhoto(t.prisma, ancienne.id, 'technicien');

        const r = await creer(
            corps(c, p, { interventionEnConflitId: ancienne.id }),
        ).expect(201);

        expect(
            await t.prisma.photo.count({
                where: { intervention_id: (r.body as { id: string }).id },
            }),
        ).toBe(0);
        expect(
            await t.prisma.photo.count({
                where: { intervention_id: ancienne.id },
            }),
        ).toBe(2);
    });

    it("CA16 — une écriture qui échoue n'enregistre rien : c'est tout ou rien [RG12]", async () => {
        const p = await planifier();
        const c = await client();
        const ancienne = await conflitDe(c.id);

        // Le déplacement retour (9h30) est pris juste avant la transaction :
        // l'intervention et ses créneaux d'intervention sont déjà écrits
        // quand l'écriture des déplacements échoue
        const espion = prendreAvantLaTransaction(p.creneaux.get(570)!);
        await creer(
            corps(c, p, { interventionEnConflitId: ancienne.id }),
        ).expect(409);
        espion.mockRestore();

        // Rien n'est resté : seule l'ancienne intervention existe, sans trace
        expect(await t.prisma.intervention.count()).toBe(1);
        const relue = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: ancienne.id },
        });
        expect(relue.commentaire_technicien).toBeNull();
        for (const m of [480, 510, 540]) {
            const creneau = await t.prisma.creneau.findUniqueOrThrow({
                where: { id: p.creneaux.get(m)! },
            });
            expect(creneau).toMatchObject({
                statut: 'Libre',
                intervention_id: null,
            });
        }
    });

    it("CA18 — depuis un conflit, l'ancienne intervention reste En conflit [RG15]", async () => {
        const p = await planifier();
        const c = await client();
        const ancienne = await conflitDe(c.id);

        await creer(
            corps(c, p, { interventionEnConflitId: ancienne.id }),
        ).expect(201);

        const relue = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: ancienne.id },
        });
        expect(relue.statut).toBe('EnConflit');
    });
});
