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
    creerPhoto,
    creerUtilisateur,
    creerZone,
    type UtilisateurDeTest,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';

// Fiche d'une intervention pour son technicien, sur PostgreSQL : droits
// d'accès de bout en bout (rôle, propriétaire, statut) et contenu renvoyé.
// Les boutons de contact et la place des actions se vérifient à l'écran
// (CA08 et CA11, critères manuels).

type Fiche = Record<string, unknown>;

// Jour fixe de l'intervention : la fiche ne dépend pas de l'instant présent
const JOUR = '2026-06-02';

describe('US-02 Ouvrir la fiche de mon intervention 2.0', () => {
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

    const fiche = (cookies: string[], id: string) =>
        request(serveur)
            .get(`/api/technicien/interventions/${id}`)
            .set('Cookie', cookies);

    it('CA01 — la fiche de l’intervention d’un autre technicien est refusée ; une intervention inexistante renvoie « introuvable » [RG3]', async () => {
        const moi = await connecte('technicien');
        const collegue = await creerUtilisateur(t.prisma, 'technicien');
        const sienne = await creerIntervention(t.prisma, {
            technicienId: collegue.id,
        });

        await fiche(moi.cookies, sienne.id).expect(403);
        await fiche(moi.cookies, randomUUID()).expect(404);
    });

    it('CA02 — une intervention qui n’est plus Planifiée est refusée avec un message et un code qui ramène à la liste [RG4]', async () => {
        const moi = await connecte('technicien');
        // Mise en conflit par l'admin entre l'affichage de la liste et le toucher
        const enConflit = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
            statut: 'EnConflit',
        });

        const r = await fiche(moi.cookies, enConflit.id).expect(409);

        // Le code fait revenir l'écran à la liste ; le message s'y affiche
        expect(r.body).toMatchObject({ code: 'INTERVENTION_NON_PLANIFIEE' });
        expect(typeof (r.body as { message: unknown }).message).toBe('string');
    });

    it('CA03 — la fiche montre le forfait, la zone et sa couleur, le client, la date et les heures de début et de fin [RG10]', async () => {
        const moi = await connecte('technicien');
        const zone = await creerZone(t.prisma, { couleur: 'Violet' });
        // 9h00 à Paris, 45 min : la fin est arrondie au créneau, 10h00
        const debut = instantDuJour(JOUR, 540);
        const i = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
            datePrevue: debut,
            dureeMinutes: 45,
        });
        await creerBlocReserve(t.prisma, {
            technicienId: moi.utilisateur.id,
            zoneId: zone.id,
            interventionId: i.id,
            jour: JOUR,
            debut: 510,
        });
        const attendu = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: i.id },
            select: {
                client: {
                    select: {
                        prenom: true,
                        nom: true,
                        telephone: true,
                        email: true,
                    },
                },
                historique_prix: {
                    select: { forfait: { select: { nom: true } } },
                },
            },
        });
        const nomZone = (
            await t.prisma.zone.findUniqueOrThrow({ where: { id: zone.id } })
        ).nom_zone;

        const r = await fiche(moi.cookies, i.id).expect(200);

        expect(r.body).toMatchObject({
            id: i.id,
            forfait: attendu.historique_prix.forfait.nom,
            zone: { nom: nomZone, couleur: 'Violet', isActive: true },
            // Téléphone et e-mail : ce que les boutons Appeler et Mail ouvrent
            client: attendu.client,
            debut: debut.toISOString(),
            fin: instantDuJour(JOUR, 600).toISOString(),
        });
    });

    it('CA04 — la fiche montre l’adresse, le type et la marque du vélo, le prix de la prestation [RG10]', async () => {
        const moi = await connecte('technicien');
        const i = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
        });
        const attendu = await t.prisma.intervention.findUniqueOrThrow({
            where: { id: i.id },
            select: {
                adresse: true,
                cycle: {
                    select: {
                        marque: { select: { libelle: true } },
                        type_cycle: { select: { libelle: true } },
                    },
                },
            },
        });

        const r = await fiche(moi.cookies, i.id).expect(200);

        expect(r.body).toMatchObject({
            // Coordonnées comprises : ce que le bouton Itinéraire ouvre
            adresse: {
                numero: attendu.adresse.numero,
                rue: attendu.adresse.rue,
                codePostal: attendu.adresse.code_postal,
                ville: attendu.adresse.ville,
                latitude: Number(attendu.adresse.latitude),
                longitude: Number(attendu.adresse.longitude),
            },
            cycle: {
                type: attendu.cycle.type_cycle.libelle,
                marque: attendu.cycle.marque.libelle,
            },
            // Le prix figé de la réservation (59 € dans la fabrique)
            prix: 59,
        });
    });

    it('CA05 — le commentaire et les photos du client apparaissent s’il y en a ; sinon leur emplacement est vide [RG10]', async () => {
        const moi = await connecte('technicien');
        const technicienId = moi.utilisateur.id;
        const avec = await creerIntervention(t.prisma, {
            technicienId,
            commentaireClient: 'Le portail est au fond de la cour.',
        });
        const photo1 = await creerPhoto(t.prisma, avec.id);
        const photo2 = await creerPhoto(t.prisma, avec.id);
        // Une photo du technicien n'est pas une photo du client
        await creerPhoto(t.prisma, avec.id, 'technicien');
        const sans = await creerIntervention(t.prisma, { technicienId });

        const rAvec = await fiche(moi.cookies, avec.id).expect(200);
        const rSans = await fiche(moi.cookies, sans.id).expect(200);

        expect(rAvec.body).toMatchObject({
            commentaireClient: 'Le portail est au fond de la cour.',
            photosClient: [photo1, photo2],
        });
        // Rien à afficher : l'écran masque l'emplacement
        expect(rSans.body).toMatchObject({
            commentaireClient: null,
            photosClient: [],
        });
    });

    it('CA07 — le commentaire partagé apparaît en entier, le plus récent en tête, lignes de l’admin et du système comprises [RG10]', async () => {
        const moi = await connecte('technicien');
        // Format du commentaire partagé : une entrée par ligne, la plus
        // récente en tête (concaténation en tête à chaque ajout)
        const commentaire = [
            '05/06/2026 10:15 — Admin : client prévenu du retard',
            '04/06/2026 18:02 — Système : intervention reconfirmée',
            '03/06/2026 09:40 — Karim : pneu arrière à prévoir',
        ].join('\n');
        const i = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
            commentaireTechnicien: commentaire,
        });

        const r = await fiche(moi.cookies, i.id).expect(200);

        expect((r.body as Fiche).commentairePartage).toBe(commentaire);
    });

    it('CA13 — un utilisateur d’un autre rôle que technicien qui demande une fiche est refusé [RG1]', async () => {
        const client = await connecte('client');
        const admin = await connecte('admin');
        // Même l'intervention du client lui-même : la route est celle du technicien
        const i = await creerIntervention(t.prisma, {
            clientId: client.utilisateur.id,
        });

        await fiche(client.cookies, i.id).expect(403);
        await fiche(admin.cookies, i.id).expect(403);
    });
});
