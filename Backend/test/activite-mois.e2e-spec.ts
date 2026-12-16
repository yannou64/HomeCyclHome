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

// Activité et chiffre d'affaires du mois, sur PostgreSQL. Ce qui dépend de la
// requête SQL ne se prouve pas sur un simulacre : les bornes du mois converties
// en instants (CA02), le filtre sur la date prévue (CA04), l'égalité avec la
// liste « Toutes » (CA06) et les montants lus en base (CA08). Compter,
// sommer et grouper par jour sont testés en unitaire
// (get-activite-mois.use-case.spec.ts).

// « Aujourd'hui » figé au 15/12/2026, 12h00 à Paris : le mois en cours est
// décembre, comme dans les exemples de la note, quel que soit le jour où le
// test tourne. Seule l'horloge Date est figée : les minuteurs restent réels,
// pour que le serveur HTTP et le pilote PostgreSQL fonctionnent normalement.
const MAINTENANT = new Date('2026-12-15T11:00:00.000Z');

type Activite = {
    mois: { du: string; au: string };
    activite: {
        total: number;
        planifiees: number;
        cloturees: number;
        annulees: number;
    };
    chiffreAffaires: { reel: number; previsionnel: number };
    histogramme: {
        jour: string;
        planifiees: number;
        enConflit: number;
        realisees: number;
    }[];
};
type Liste = { meta: { total: number } };

// Un instant à l'heure d'horloge de Paris (« 00:30 » = 30 minutes)
const a = (jour: string, minutes: number) => instantDuJour(jour, minutes);

describe("US-03 Afficher l'activité et le chiffre d'affaires du mois 2.0", () => {
    let t: ApplicationDeTest;
    let serveur: Server;
    let cookiesAdmin: string[];

    beforeAll(async () => {
        jest.useFakeTimers({
            now: MAINTENANT,
            doNotFake: [
                'hrtime',
                'nextTick',
                'performance',
                'queueMicrotask',
                'requestAnimationFrame',
                'cancelAnimationFrame',
                'requestIdleCallback',
                'cancelIdleCallback',
                'setImmediate',
                'clearImmediate',
                'setInterval',
                'clearInterval',
                'setTimeout',
                'clearTimeout',
            ],
        });
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        const admin = await creerUtilisateur(t.prisma, 'admin');
        cookiesAdmin = await seConnecter(t.app, admin);
    });

    afterAll(async () => {
        await t.app.close();
        jest.useRealTimers();
    });

    const activite = async () =>
        (
            await request(serveur)
                .get('/api/admin/stats/activite')
                .set('Cookie', cookiesAdmin)
                .expect(200)
        ).body as Activite;

    it('CA01 — un utilisateur sans le rôle admin qui demande l’activité du mois est refusé [RG1]', async () => {
        await request(serveur).get('/api/admin/stats/activite').expect(401);

        for (const role of ['client', 'technicien'] as const) {
            const cookies = await seConnecter(
                t.app,
                await creerUtilisateur(t.prisma, role),
            );
            await request(serveur)
                .get('/api/admin/stats/activite')
                .set('Cookie', cookies)
                .expect(403);
        }
    });

    it('CA02 — le 15/12 : le 01/12 à 00h30 et le 31/12 à 23h30 comptent, le 30/11 à 23h30 et le 01/01 à 00h30 ne comptent pas [RG13]', async () => {
        // 01/12 à 00h30 à Paris = 30/11 à 23h30 UTC : un mois calculé en UTC
        // l'écarterait ; 31/12 à 23h30 à Paris = 31/12 à 22h30 UTC
        for (const datePrevue of [
            a('2026-12-01', 30),
            a('2026-12-31', 23 * 60 + 30),
            a('2026-11-30', 23 * 60 + 30),
            a('2027-01-01', 30),
        ]) {
            await creerIntervention(t.prisma, { datePrevue });
        }

        const reponse = await activite();

        expect(reponse.mois).toEqual({ du: '2026-12-01', au: '2026-12-31' });
        expect(reponse.activite.total).toBe(2);
    });

    it('CA04 — une Réalisée prévue le 28/11 et clôturée le 02/12 ne compte pas en décembre [RG13, RG14]', async () => {
        await creerIntervention(t.prisma, {
            statut: 'Realisee',
            datePrevue: a('2026-11-28', 600),
            dateCloture: a('2026-12-02', 600),
        });

        const reponse = await activite();

        expect(reponse.activite).toEqual({
            total: 0,
            planifiees: 0,
            cloturees: 0,
            annulees: 0,
        });
    });

    it('CA06 — les cards Total, Planifiées et Annulées donnent le même nombre que l’onglet Toutes filtré sur la période du mois, et sur le statut [RG10, RG14]', async () => {
        const decembre = a('2026-12-10', 600);
        for (const statut of [
            'Planifiee',
            'Planifiee',
            'EnConflit',
            'Realisee',
            'Annulee',
        ] as const) {
            await creerIntervention(t.prisma, { statut, datePrevue: decembre });
        }
        // Hors du mois : ni dans la card, ni dans la liste
        await creerIntervention(t.prisma, {
            datePrevue: a('2026-11-20', 600),
        });

        const { mois, activite: cards } = await activite();

        // La liste que chaque card ouvre (RG17) : « Toutes », la période du
        // mois renvoyée par le tableau de bord, et le statut s'il y en a un
        const totalListe = async (statut?: string) =>
            (
                (
                    await request(serveur)
                        .get('/api/admin/interventions')
                        .query({
                            onglet: 'toutes',
                            du: mois.du,
                            au: mois.au,
                            ...(statut ? { statut } : {}),
                        })
                        .set('Cookie', cookiesAdmin)
                        .expect(200)
                ).body as Liste
            ).meta.total;

        expect(cards.total).toBe(5);
        expect(cards.total).toBe(await totalListe());
        expect(cards.planifiees).toBe(await totalListe('Planifiee'));
        expect(cards.annulees).toBe(await totalListe('Annulee'));
    });

    it('CA08 — avec ce même mois et deux Planifiées à 40 € et 55 €, le prévisionnel vaut 170 € [RG15]', async () => {
        const decembre = a('2026-12-10', 600);
        // Le mois de CA07 : réel 45 + 30 = 75 €
        const cloturee = await creerIntervention(t.prisma, {
            statut: 'Realisee',
            datePrevue: decembre,
            dateCloture: a('2026-12-11', 600),
        });
        await creerPaiement(t.prisma, cloturee.id, { montant: 45 });
        const nonCloturee = await creerIntervention(t.prisma, {
            statut: 'Realisee',
            datePrevue: decembre,
        });
        await creerPaiement(t.prisma, nonCloturee.id, { montant: 30 });
        const annulee = await creerIntervention(t.prisma, {
            statut: 'Annulee',
            datePrevue: decembre,
        });
        await creerPaiement(t.prisma, annulee.id, { montant: 20 });
        await creerIntervention(t.prisma, {
            statut: 'EnConflit',
            datePrevue: decembre,
        });
        // Les deux Planifiées et leur prix figé
        await creerIntervention(t.prisma, { datePrevue: decembre, prix: 40 });
        await creerIntervention(t.prisma, { datePrevue: decembre, prix: 55 });

        const { chiffreAffaires } = await activite();

        expect(chiffreAffaires).toEqual({ reel: 75, previsionnel: 170 });
    });
});
