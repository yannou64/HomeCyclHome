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

// Saisie du paiement par le technicien, sur PostgreSQL : droits d'accès de
// bout en bout (rôle, propriétaire, statut, heure de début) et validations
// du DTO par le vrai ValidationPipe. Trois routes :
//  - GET  …/:id/declaration               : prix et modes (séquence, étapes 3 à 8)
//  - POST …/:id/declaration/verification  : contrôle de la saisie, sans
//                                           écriture (séquence, étapes 13 à 16)
//  - GET  …/:id (fiche)                    : `declarable`, qui active le bouton
// Le prix en lecture seule, le préremplissage et le clavier numérique se
// vérifient à l'écran (CA05, CA06, CA10, critères manuels).

const UNE_HEURE = 60 * 60 * 1000;

// Corps de la vérification : seul ce que le test fait varier change
type Saisie = { montant?: unknown; mode?: unknown; commentaire?: string };
const SAISIE_VALIDE: Saisie = { montant: 59, mode: 'Espèces' };

// Les messages d'un refus, qu'ils viennent d'une exception métier (un
// texte) ou du ValidationPipe (une liste), réunis en un seul texte
function messages(corps: unknown): string {
    const { message } = corps as { message: string | string[] };
    return Array.isArray(message) ? message.join(' | ') : message;
}

describe("US-01 Saisir le paiement de l'intervention 2.0", () => {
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

    const url = (id: string) => `/api/technicien/interventions/${id}`;

    const saisie = (cookies: string[], id: string) =>
        request(serveur)
            .get(`${url(id)}/declaration`)
            .set('Cookie', cookies);

    const verifier = (cookies: string[], id: string, corps: Saisie) =>
        request(serveur)
            .post(`${url(id)}/declaration/verification`)
            .set('Cookie', cookies)
            .send(corps);

    // Le statut en base : la vérification n'écrit jamais rien
    const statutEnBase = async (id: string) =>
        (
            await t.prisma.intervention.findUniqueOrThrow({
                where: { id },
                select: { statut: true },
            })
        ).statut;

    // Une intervention du technicien connecté, commencée il y a une heure
    async function commencee(technicienId: string) {
        return creerIntervention(t.prisma, {
            technicienId,
            datePrevue: new Date(Date.now() - UNE_HEURE),
        });
    }

    it('CA01 — un utilisateur d’un autre rôle, ou un technicien pour l’intervention d’un collègue, est refusé [RG1]', async () => {
        const collegue = await creerUtilisateur(t.prisma, 'technicien');
        const intervention = await commencee(collegue.id);

        // Autre rôle : refusé par le guard, sur les deux routes
        for (const role of ['client', 'admin'] as const) {
            const autre = await connecte(role);
            await saisie(autre.cookies, intervention.id).expect(403);
            await verifier(
                autre.cookies,
                intervention.id,
                SAISIE_VALIDE,
            ).expect(403);
        }

        // Technicien, mais pas le sien : refusé par le use case
        const moi = await connecte('technicien');
        await saisie(moi.cookies, intervention.id).expect(403);
        await verifier(moi.cookies, intervention.id, SAISIE_VALIDE).expect(403);
    });

    it('CA02 — une intervention qui n’est pas Planifiée est refusée [RG1]', async () => {
        const moi = await connecte('technicien');

        for (const statut of ['EnConflit', 'Realisee', 'Annulee'] as const) {
            const i = await creerIntervention(t.prisma, {
                technicienId: moi.utilisateur.id,
                statut,
                datePrevue: new Date(Date.now() - UNE_HEURE),
            });

            // Même code que la fiche : l'écran revient à la liste
            const r = await saisie(moi.cookies, i.id).expect(409);
            expect(r.body).toMatchObject({
                code: 'INTERVENTION_NON_PLANIFIEE',
            });
            await verifier(moi.cookies, i.id, SAISIE_VALIDE).expect(409);
        }
    });

    it('CA03 — une intervention de la section Non traitées peut être déclarée [RG1]', async () => {
        const moi = await connecte('technicien');
        // Planifiée la veille, jamais déclarée : section Non traitées
        const enRetard = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
            datePrevue: new Date(Date.now() - 24 * UNE_HEURE),
        });

        const fiche = await request(serveur)
            .get(url(enRetard.id))
            .set('Cookie', moi.cookies)
            .expect(200);
        expect(fiche.body).toMatchObject({ declarable: true });

        const r = await saisie(moi.cookies, enRetard.id).expect(200);
        expect(r.body).toMatchObject({ prix: 59 });
        await verifier(moi.cookies, enRetard.id, SAISIE_VALIDE).expect(204);
    });

    it('CA04 — tant que l’heure de début n’est pas passée, la fiche n’est pas déclarable et une demande directe au serveur est refusée [RG2]', async () => {
        const moi = await connecte('technicien');
        const aVenir = await creerIntervention(t.prisma, {
            technicienId: moi.utilisateur.id,
            datePrevue: new Date(Date.now() + UNE_HEURE),
        });

        // L'écran rend le bouton inactif d'après ce champ
        const fiche = await request(serveur)
            .get(url(aVenir.id))
            .set('Cookie', moi.cookies)
            .expect(200);
        expect(fiche.body).toMatchObject({ declarable: false });

        // Une demande directe est refusée, avec le code du refus de RG6
        // de « Modifier le statut » (même règle, même code)
        const r = await saisie(moi.cookies, aVenir.id).expect(409);
        expect(r.body).toMatchObject({ code: 'DEBUT_NON_PASSE' });
        const v = await verifier(moi.cookies, aVenir.id, SAISIE_VALIDE).expect(
            409,
        );
        expect(v.body).toMatchObject({ code: 'DEBUT_NON_PASSE' });
    });

    it('CA11 — un montant absent ou négatif est refusé avec un message précis [RG4]', async () => {
        const moi = await connecte('technicien');
        const i = await commencee(moi.utilisateur.id);

        const absent = await verifier(moi.cookies, i.id, {
            mode: 'Espèces',
        }).expect(400);
        expect(messages(absent.body)).toContain(
            'Le montant encaissé est obligatoire',
        );

        const negatif = await verifier(moi.cookies, i.id, {
            montant: -5,
            mode: 'Espèces',
        }).expect(400);
        expect(messages(negatif.body)).toContain(
            'Le montant encaissé ne peut pas être négatif.',
        );

        expect(await statutEnBase(i.id)).toBe('Planifiee');
    });

    it('CA12 — un mode absent ou inconnu est refusé avec un message précis [RG4]', async () => {
        const moi = await connecte('technicien');
        const i = await commencee(moi.utilisateur.id);

        const absent = await verifier(moi.cookies, i.id, {
            montant: 59,
        }).expect(400);
        expect(messages(absent.body)).toContain(
            'Le mode de paiement est obligatoire.',
        );

        const inconnu = await verifier(moi.cookies, i.id, {
            montant: 59,
            mode: 'Bitcoin',
        }).expect(400);
        expect(messages(inconnu.body)).toContain(
            'Le mode de paiement est inconnu.',
        );

        expect(await statutEnBase(i.id)).toBe('Planifiee');
    });

    it('CA13 — un montant à zéro est accepté [RG4]', async () => {
        const moi = await connecte('technicien');
        const i = await commencee(moi.utilisateur.id);

        await verifier(moi.cookies, i.id, {
            montant: 0,
            mode: 'Espèces',
        }).expect(204);

        // Vérifier n'est pas déclarer : rien n'est écrit
        expect(await statutEnBase(i.id)).toBe('Planifiee');
    });

    it('CA14 — un montant différent du prix est accepté [RG5]', async () => {
        const moi = await connecte('technicien');
        // Prix figé : 59 €
        const i = await commencee(moi.utilisateur.id);

        await verifier(moi.cookies, i.id, {
            montant: 72.5,
            mode: 'Carte bancaire',
        }).expect(204);
        expect(await statutEnBase(i.id)).toBe('Planifiee');
    });
});
