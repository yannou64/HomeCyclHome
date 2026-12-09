import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import {
    creerBlocReserve,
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
} from '../src/shared/domain/jour-travail';

// « Mes interventions » du technicien, sur PostgreSQL : droit d'accès de bout
// en bout, filtrage par la base et contenu renvoyé. Le classement en sections
// dépend de l'instant présent : il est testé en unitaire avec une horloge
// simulée (get-technicien-interventions.use-case.spec.ts).

type Item = Record<string, unknown> & { id: string };
type Sections = { nonTraitees: Item[]; aujourdhui: Item[]; aVenir: Item[] };

// Les trois sections mises bout à bout : CA04, CA05 et CA19 portent sur le
// contenu de la liste, quelle que soit la section
const toutes = (s: Sections): Item[] => [
    ...s.nonTraitees,
    ...s.aujourdhui,
    ...s.aVenir,
];

describe('US-01 Consulter la liste de mes interventions 2.0', () => {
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

    const liste = (cookies: string[]) =>
        request(serveur)
            .get('/api/technicien/interventions')
            .set('Cookie', cookies);

    it('CA02 — un utilisateur d’un autre rôle qui appelle la route est refusé [RG1]', async () => {
        const client = await connecte('client');
        const admin = await connecte('admin');

        await liste(client.cookies).expect(403);
        await liste(admin.cookies).expect(403);
    });

    it('CA04 — la liste ne contient que les interventions du technicien connecté [RG3]', async () => {
        const moi = await connecte('technicien');
        const collegue = await creerUtilisateur(t.prisma, 'technicien');
        const mienne = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
        });
        await creerIntervention(t.prisma, { technicienId: collegue.id });

        const r = await liste(moi.cookies).expect(200);

        expect(toutes(r.body as Sections).map((i) => i.id)).toEqual([
            mienne.id,
        ]);
    });

    it('CA05 — les interventions En conflit, Réalisées ou Annulées n’y figurent pas : seules les Planifiées apparaissent [RG4]', async () => {
        const moi = await connecte('technicien');
        const technicienId = moi.utilisateur.id;
        const planifiee = await creerIntervention(t.prisma, { technicienId });
        for (const statut of ['EnConflit', 'Realisee', 'Annulee'] as const) {
            await creerIntervention(t.prisma, { technicienId, statut });
        }

        const r = await liste(moi.cookies).expect(200);

        expect(toutes(r.body as Sections).map((i) => i.id)).toEqual([
            planifiee.id,
        ]);
    });

    it('CA12 — une card d’Aujourd’hui ou d’À venir donne le forfait, la zone et sa couleur, le nom du client, la date et l’heure, le type et la marque du vélo [RG7]', async () => {
        const moi = await connecte('technicien');
        const zone = await creerZone(t.prisma, { couleur: 'Bleu' });
        // Demain à 9h00 à Paris : dans À venir quel que soit le jour du test
        const demain = ajouterJours(aujourdHui(), 1);
        const debut = instantDuJour(demain, 540);
        const i = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
            datePrevue: debut,
        });
        // La zone se lit sur les créneaux du bloc (écart W4)
        await creerBlocReserve(t.prisma, {
            technicienId: moi.utilisateur.id,
            zoneId: zone.id,
            interventionId: i.id,
            jour: demain,
            debut: 510,
        });
        // Valeurs attendues, lues en base
        const attendu = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: i.id },
            select: {
                client: { select: { prenom: true, nom: true } },
                historique_prix: {
                    select: { forfait: { select: { nom: true } } },
                },
                cycle: {
                    select: {
                        marque: { select: { libelle: true } },
                        type_cycle: { select: { libelle: true } },
                    },
                },
            },
        });
        const nomZone = (
            await t.prisma.zone.findUniqueOrThrow({ where: { id: zone.id } })
        ).nom_zone;

        const r = await liste(moi.cookies).expect(200);

        expect((r.body as Sections).aVenir).toEqual([
            {
                id: i.id,
                debut: debut.toISOString(),
                forfait: attendu.historique_prix.forfait.nom,
                zone: { nom: nomZone, couleur: 'Bleu', isActive: true },
                client: {
                    prenom: attendu.client.prenom,
                    nom: attendu.client.nom,
                },
                cycle: {
                    type: attendu.cycle.type_cycle.libelle,
                    marque: attendu.cycle.marque.libelle,
                },
                repere: false,
            },
        ]);
    });

    it('CA19 — après un changement fait par l’admin, la liste relue reflète ce changement [RG14]', async () => {
        const moi = await connecte('technicien');
        const technicienId = moi.utilisateur.id;
        const i = await creerIntervention(t.prisma, { technicienId });

        const avant = await liste(moi.cookies).expect(200);
        expect(toutes(avant.body as Sections).map((x) => x.id)).toEqual([i.id]);

        // L'admin met l'intervention en conflit, et une nouvelle est réservée
        await t.prisma.intervention.update({
            where: { id: i.id },
            data: { statut: 'EnConflit' },
        });
        const nouvelle = await creerIntervention(t.prisma, { technicienId });

        // Le retour sur la liste ou « tirer pour actualiser » rappelle la
        // route : elle relit la base, sans cache
        const apres = await liste(moi.cookies).expect(200);
        expect(toutes(apres.body as Sections).map((x) => x.id)).toEqual([
            nouvelle.id,
        ]);
    });
});
