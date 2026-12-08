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
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
    jourTravail,
    minutesDuJour,
} from '../src/shared/domain/jour-travail';
import {
    PLANNING_REPO,
    type IPlanningRepository,
} from '../src/features/planning/repositories/planning.repository.interface';

// Libération des créneaux d'un technicien (séquence de l'US-02) :
// - POST …/liberation/apercu : les nombres de l'avertissement, sans écriture ;
// - POST …/liberation        : la libération, avec confirmation.
// Tout passe par PostgreSQL : transaction, verrou, créneaux hors plage.
describe('US-02 Libérer les créneaux et traiter les interventions touchées 2.0', () => {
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

    // Un jour toujours dans le futur, quelle que soit l'heure du test
    const JOUR = ajouterJours(aujourdHui(), 2);
    const le = (minutes: number, jour = JOUR) => instantDuJour(jour, minutes);

    const routeLiberation = (technicienId: string) =>
        `/api/admin/planning/techniciens/${technicienId}/liberation`;

    /** Un admin connecté, un technicien et une zone. */
    async function preparer() {
        const admin = await creerUtilisateur(t.prisma, 'admin');
        const technicien = await creerUtilisateur(t.prisma, 'technicien');
        const zone = await creerZone(t.prisma);
        return {
            cookies: await seConnecter(t.app, admin),
            technicienId: technicien.id,
            zoneId: zone.id,
        };
    }

    /** Plage du jour, de `debut` à `fin` (minutes d'horloge), confirmée. */
    function plage(debut: number, fin: number, surcharge = {}) {
        return {
            dateDebut: JOUR,
            heureDebut: debut,
            dateFin: JOUR,
            heureFin: fin,
            confirmation: true,
            ...surcharge,
        };
    }

    function liberer(cookies: string[], technicienId: string, corps: object) {
        return request(serveur)
            .post(routeLiberation(technicienId))
            .set('Cookie', cookies)
            .send(corps);
    }

    /** Créneaux Libres du technicien, aux minutes données du jour. */
    async function libres(
        technicienId: string,
        zoneId: string,
        minutes: number[],
    ) {
        const ids: string[] = [];
        for (const m of minutes) {
            const c = await creerCreneau(t.prisma, {
                technicienId,
                zoneId,
                dateDebut: le(m),
            });
            ids.push(c.id);
        }
        return ids;
    }

    /** Créneaux d'un technicien, lisibles : jour, minutes, statut, lien. */
    async function creneauxDe(technicienId: string) {
        const lignes = await t.prisma.creneau.findMany({
            where: { technicien_id: technicienId },
            orderBy: { date_debut: 'asc' },
        });
        return lignes.map((c) => ({
            id: c.id,
            jour: jourTravail(c.date_debut),
            minutes: minutesDuJour(c.date_debut),
            statut: c.statut,
            interventionId: c.intervention_id,
        }));
    }

    const creneau = (id: string) =>
        t.prisma.creneau.findUnique({
            where: { id },
            select: { statut: true, intervention_id: true },
        });

    const intervention = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({ where: { id } });

    it('CA01 — refuse la libération à un utilisateur sans le rôle admin [RG1]', async () => {
        const { technicienId, zoneId } = await preparer();
        await libres(technicienId, zoneId, [840]);

        await request(serveur)
            .post(routeLiberation(technicienId))
            .send(plage(780, 1020))
            .expect(401);
        for (const role of ['technicien', 'client'] as const) {
            const utilisateur = await creerUtilisateur(t.prisma, role);
            await liberer(
                await seConnecter(t.app, utilisateur),
                technicienId,
                plage(780, 1020),
            ).expect(403);
        }
        // Rien n'est supprimé
        expect(await t.prisma.creneau.count()).toBe(1);
    });

    it('CA02 — annonce dans l’avertissement le nombre de créneaux supprimés et d’interventions touchées [RG7]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        // 13h00–17h00 : deux Libres, un bloc de 4 créneaux, un Libre
        await libres(technicienId, zoneId, [780, 810, 990]);
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
        });

        const reponse = await request(serveur)
            .post(`${routeLiberation(technicienId)}/apercu`)
            .set('Cookie', cookies)
            .send(plage(780, 1020))
            .expect(200);

        expect(reponse.body).toEqual({
            creneauxSupprimes: 7,
            interventionsTouchees: 1,
        });
    });

    it('CA03 — compte les interventions dont au moins un créneau d’intervention ou de déplacement est dans la plage [RG7, RG9]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const parSonRetour = await creerIntervention(t.prisma, {
            technicienId,
        });
        const parSonAller = await creerIntervention(t.prisma, {
            technicienId,
        });
        // Bloc 11h30–13h30 : seul son retour (13h00) est dans la plage
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: parSonRetour.id,
            jour: JOUR,
            debut: 690,
        });
        // Bloc 16h00–18h00 : seul son aller (16h00) est dans la plage
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: parSonAller.id,
            jour: JOUR,
            debut: 960,
        });

        // Plage 13h00–16h30 : deux déplacements, aucun créneau réservé
        const reponse = await request(serveur)
            .post(`${routeLiberation(technicienId)}/apercu`)
            .set('Cookie', cookies)
            .send(plage(780, 990))
            .expect(200);

        expect(reponse.body).toEqual({
            creneauxSupprimes: 2,
            interventionsTouchees: 2,
        });
    });

    it('CA04 — ne modifie rien sans la confirmation de l’admin [RG7]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
        });
        const creneauxAvant = await creneauxDe(technicienId);
        const interventionAvant = await intervention(touchee.id);

        // L'admin a annulé l'avertissement : une libération envoyée sans
        // confirmation est refusée, avec les nombres de l'avertissement
        const reponse = await liberer(
            cookies,
            technicienId,
            plage(780, 1020, { confirmation: undefined }),
        ).expect(409);

        expect(reponse.body).toMatchObject({
            creneauxSupprimes: 4,
            interventionsTouchees: 1,
        });
        expect(await creneauxDe(technicienId)).toEqual(creneauxAvant);
        expect(await intervention(touchee.id)).toEqual(interventionAvant);
    });

    it('CA05 — supprime tous les créneaux de la plage, quel que soit leur statut [RG8]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        await libres(technicienId, zoneId, [780, 990]);
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
        });

        const reponse = await liberer(
            cookies,
            technicienId,
            plage(780, 1020),
        ).expect(201);

        // Libres, déplacements et créneaux réservés : plus rien
        expect(await creneauxDe(technicienId)).toEqual([]);
        expect(reponse.body).toEqual({
            creneauxSupprimes: 6,
            interventionsEnConflit: 1,
        });
    });

    it('CA06 — laisse inchangés les créneaux hors plage et ceux d’un autre technicien [RG4]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const autre = await creerUtilisateur(t.prisma, 'technicien');
        await libres(technicienId, zoneId, [750, 780, 990, 1020, 1050]);
        // Le lendemain, même heure : hors plage
        await creerCreneau(t.prisma, {
            technicienId,
            zoneId,
            dateDebut: le(780, ajouterJours(JOUR, 1)),
        });
        await libres(autre.id, zoneId, [780, 900]);
        const autreAvant = await creneauxDe(autre.id);

        await liberer(cookies, technicienId, plage(780, 1020)).expect(201);

        // Restent : 12h30, 17h00, 17h30 et le lendemain
        expect(
            (await creneauxDe(technicienId)).map((c) => [c.jour, c.minutes]),
        ).toEqual([
            [JOUR, 750],
            [JOUR, 1020],
            [JOUR, 1050],
            [ajouterJours(JOUR, 1), 780],
        ]);
        expect(await creneauxDe(autre.id)).toEqual(autreAvant);
    });

    it('CA07 — passe en conflit une intervention dont un créneau d’intervention est dans la plage, date, heure et technicien conservés [RG9]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        const avant = await intervention(touchee.id);
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
        });

        // Plage 14h30–15h00 : le premier créneau réservé seulement
        await liberer(cookies, technicienId, plage(870, 900)).expect(201);

        const apres = await intervention(touchee.id);
        expect(apres.statut).toBe('EnConflit');
        expect(apres.date_prevue).toEqual(avant.date_prevue);
        expect(apres.technicien_id).toBe(avant.technicien_id);
        expect(apres.duree_minutes_snapshot).toBe(avant.duree_minutes_snapshot);
    });

    it('CA08 — passe en conflit une intervention dont seul un créneau de déplacement est dans la plage [RG9]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        // Bloc 16h00–18h00 : aller à 16h00
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 960,
        });

        // Plage 13h00–16h30 : le seul déplacement aller
        await liberer(cookies, technicienId, plage(780, 990)).expect(201);

        expect((await intervention(touchee.id)).statut).toBe('EnConflit');
    });

    it('CA09 — supprime le créneau d’une intervention Réalisée ou déjà En conflit sans changer son statut [RG9]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const realisee = await creerIntervention(t.prisma, {
            technicienId,
            statut: 'Realisee',
        });
        const enConflit = await creerIntervention(t.prisma, {
            technicienId,
            statut: 'EnConflit',
        });
        // Deux blocs de 4 créneaux réservés, 8h00–11h00 et 14h00–17h00
        const blocRealisee = await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: realisee.id,
            jour: JOUR,
            debut: 480,
            nbReserves: 4,
        });
        const blocEnConflit = await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: enConflit.id,
            jour: JOUR,
            debut: 840,
            nbReserves: 4,
        });

        // Plage 9h30–14h30 : la fin du premier bloc, le début du second
        await liberer(cookies, technicienId, plage(570, 870)).expect(201);

        // Les créneaux de la plage sont supprimés…
        expect(await creneau(blocRealisee[3])).toBeNull(); // 9h30
        expect(await creneau(blocEnConflit[0])).toBeNull(); // 14h00
        // … les statuts sont gardés, sans trace…
        for (const id of [realisee.id, enConflit.id]) {
            const apres = await intervention(id);
            expect(apres.commentaire_technicien).toBeNull();
        }
        expect((await intervention(realisee.id)).statut).toBe('Realisee');
        expect((await intervention(enConflit.id)).statut).toBe('EnConflit');
        // … et sans autre effet : leurs créneaux hors plage restent
        // réservés (écart du 08/12/2026)
        expect(await creneau(blocRealisee[1])).toEqual({
            statut: 'InterventionReservee',
            intervention_id: realisee.id,
        });
        expect(await creneau(blocEnConflit[2])).toEqual({
            statut: 'InterventionReservee',
            intervention_id: enConflit.id,
        });
    });

    it('CA10 — concatène en tête du commentaire partagé la date, l’heure, « Système » et « planning du technicien libéré par l’admin » [RG12]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, {
            technicienId,
            commentaireTechnicien: 'Ancienne note',
        });
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
        });

        await liberer(cookies, technicienId, plage(780, 1020)).expect(201);

        // « JJ/MM/AAAA HH:MM — Système : … », en tête, l'ancienne note après.
        // La même transaction est prouvée par CA16 (échec : rien n'est écrit).
        expect((await intervention(touchee.id)).commentaire_technicien).toMatch(
            /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Système : planning du technicien libéré par l’admin\nAncienne note$/,
        );
    });

    it('CA11 — rend Libres les créneaux du bloc hors plage d’une intervention passée en conflit [RG10]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        // Bloc 14h00–17h00 : aller 14h00, réservés 14h30 à 16h00, retour 16h30
        const [aller, r1, r2, r3, r4, retour] = await creerBlocReserve(
            t.prisma,
            {
                technicienId,
                zoneId,
                interventionId: touchee.id,
                jour: JOUR,
                debut: 840,
                nbReserves: 4,
            },
        );

        // Plage 13h00–15h00 : l'aller et le premier créneau réservé
        await liberer(cookies, technicienId, plage(780, 900)).expect(201);

        expect(await creneau(aller)).toBeNull();
        expect(await creneau(r1)).toBeNull();
        for (const id of [r2, r3, r4, retour]) {
            expect((await creneau(id))?.statut).toBe('Libre');
        }
    });

    it('CA12 — garde Déplacement un déplacement partagé avec une autre intervention encore valide [RG10]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        const voisine = await creerIntervention(t.prisma, { technicienId });
        // Touchée : aller 14h00, réservés 14h30 et 15h00, retour 15h30,
        // partagé avec la voisine : réservés 16h00 et 16h30, retour 17h00
        const [, , r2, partage] = await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
        });
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: voisine.id,
            jour: JOUR,
            debut: 930,
            deplacementAllerPartage: true,
        });

        // Plage 13h00–15h00 : l'aller et le premier créneau réservé
        await liberer(cookies, technicienId, plage(780, 900)).expect(201);

        expect((await creneau(r2))?.statut).toBe('Libre');
        expect(await creneau(partage)).toEqual({
            statut: 'Deplacement',
            intervention_id: null,
        });
        expect((await intervention(voisine.id)).statut).toBe('Planifiee');
    });

    it('CA13 — rend Libre un déplacement partagé hors plage dont les deux interventions sont en conflit [RG10]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        // La voisine est déjà En conflit et n'a plus de créneau : une
        // libération précédente a rendu Libres ses créneaux (16h00, 16h30)
        // et gardé le déplacement de 15h30, alors partagé avec la touchée
        const voisine = await creerIntervention(t.prisma, {
            technicienId,
            statut: 'EnConflit',
        });
        const [, , , partage] = await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
        });
        await libres(technicienId, zoneId, [960, 990]);

        // Plage 13h00–15h00 : la touchée passe en conflit à son tour
        await liberer(cookies, technicienId, plage(780, 900)).expect(201);

        // Plus aucune des deux n'a besoin du déplacement (15h30, hors plage)
        expect(await creneau(partage)).toEqual({
            statut: 'Libre',
            intervention_id: null,
        });
        expect((await intervention(touchee.id)).statut).toBe('EnConflit');
        expect((await intervention(voisine.id)).statut).toBe('EnConflit');
    });

    it('CA14 — laisse inchangée une intervention non touchée [RG9]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const nonTouchee = await creerIntervention(t.prisma, {
            technicienId,
            commentaireTechnicien: 'Note',
        });
        // Bloc 17h00–19h00 : il commence à la fin (exclue) de la plage
        const bloc = await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: nonTouchee.id,
            jour: JOUR,
            debut: 1020,
        });
        await libres(technicienId, zoneId, [840]);
        const avant = await intervention(nonTouchee.id);
        const blocAvant = await t.prisma.creneau.findMany({
            where: { id: { in: bloc } },
            orderBy: { date_debut: 'asc' },
        });

        await liberer(cookies, technicienId, plage(780, 1020)).expect(201);

        expect(await intervention(nonTouchee.id)).toEqual(avant);
        expect(
            await t.prisma.creneau.findMany({
                where: { id: { in: bloc } },
                orderBy: { date_debut: 'asc' },
            }),
        ).toEqual(blocAvant);
    });

    it('CA15 — supprime tous les créneaux à venir avec l’option « à partir de ce moment », avec le même traitement des interventions [RG5]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        await libres(technicienId, zoneId, [750, 780, 1170]);
        // Un bloc dix jours plus tard
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: ajouterJours(JOUR, 10),
            debut: 480,
        });

        // À partir de 13h00, sans fin : la fin transmise est ignorée
        await liberer(cookies, technicienId, {
            dateDebut: JOUR,
            heureDebut: 780,
            aPartirDeCeMoment: true,
            confirmation: true,
        }).expect(201);

        // Reste le seul créneau d'avant le début (12h30)
        expect(
            (await creneauxDe(technicienId)).map((c) => [c.jour, c.minutes]),
        ).toEqual([[JOUR, 750]]);
        expect((await intervention(touchee.id)).statut).toBe('EnConflit');
    });

    it('CA16 — ne modifie rien quand une écriture échoue : suppression, conflits et libération sont tout ou rien [RG11]', async () => {
        const { technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        // Bloc de 4 créneaux réservés : la plage n'en prend que le début,
        // il reste donc des créneaux à rendre Libres (dernière écriture)
        await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
            nbReserves: 4,
        });
        const creneauxAvant = await creneauxDe(technicienId);
        const interventionAvant = await intervention(touchee.id);
        const repo = t.app.get<IPlanningRepository>(PLANNING_REPO);

        // Déclencheur de test : toute modification d'un créneau échoue. La
        // dernière écriture (rendre Libres les créneaux restants) échoue
        // donc APRÈS le passage en conflit, la trace et la suppression.
        await t.prisma.$executeRawUnsafe(`
            CREATE OR REPLACE FUNCTION echec_de_test() RETURNS trigger AS $$
            BEGIN RAISE EXCEPTION 'échec de test'; END $$ LANGUAGE plpgsql
        `);
        await t.prisma.$executeRawUnsafe(`
            CREATE TRIGGER echec_de_test BEFORE UPDATE ON "Creneaux"
            FOR EACH ROW EXECUTE FUNCTION echec_de_test()
        `);
        try {
            await expect(
                repo.libererPlage({
                    technicienId,
                    debut: le(780),
                    fin: le(900),
                    entreeConflit: 'entrée de test',
                }),
            ).rejects.toThrow();
        } finally {
            await t.prisma.$executeRawUnsafe(
                'DROP TRIGGER IF EXISTS echec_de_test ON "Creneaux"',
            );
            await t.prisma.$executeRawUnsafe(
                'DROP FUNCTION IF EXISTS echec_de_test()',
            );
        }

        // Transaction annulée : créneaux, statut et commentaire intacts
        expect(await creneauxDe(technicienId)).toEqual(creneauxAvant);
        expect(await intervention(touchee.id)).toEqual(interventionAvant);
    });

    it('CA19 — supprime le créneau de 13h00 et garde celui de 15h00 pour une plage de 13h00 à 15h00 [RG4]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const [treizeHeures, quinzeHeures] = await libres(
            technicienId,
            zoneId,
            [780, 900],
        );

        await liberer(cookies, technicienId, plage(780, 900)).expect(201);

        expect(await creneau(treizeHeures)).toBeNull();
        expect(await creneau(quinzeHeures)).toEqual({
            statut: 'Libre',
            intervention_id: null,
        });
    });

    it('CA20 — vide le lien vers l’intervention d’un créneau qui redevient Libre [RG10]', async () => {
        const { cookies, technicienId, zoneId } = await preparer();
        const touchee = await creerIntervention(t.prisma, { technicienId });
        const [, , r2] = await creerBlocReserve(t.prisma, {
            technicienId,
            zoneId,
            interventionId: touchee.id,
            jour: JOUR,
            debut: 840,
        });

        // Plage 13h00–15h00 : le second créneau réservé (15h00) reste hors
        // plage et redevient Libre (le cas « Déplacement » n'existe pas
        // dans une libération, écart du 08/12/2026)
        await liberer(cookies, technicienId, plage(780, 900)).expect(201);

        expect(await creneau(r2)).toEqual({
            statut: 'Libre',
            intervention_id: null,
        });
    });
});
