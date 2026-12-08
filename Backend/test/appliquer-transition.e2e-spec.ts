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
    creerPaiement,
    creerUtilisateur,
    creerZone,
    type OptionsIntervention,
} from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import { instantDuJour } from '../src/shared/domain/jour-travail';

// Application d'une transition par l'admin, sur PostgreSQL : écriture
// conditionnelle et concurrence, tout ou rien, les trois transitions sans
// exigence de paiement ni d'annulation, et la trace dans le commentaire
// partagé. Les refus du tableau sont testés avec l'US-01.

// Un jour de Paris passé : les interventions ont commencé (RG13 : le retour
// en Planifiée est accepté même après l'heure de début)
const JOUR = '2026-11-02';
const DEBUT_BLOC = 480; // 8h00 ; l'intervention commence après le déplacement

// Une entrée de l'admin : « JJ/MM/AAAA HH:MM — Admin : … »
const ENTREE_ADMIN = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} — Admin : /;

describe('US-04 Appliquer et tracer la transition 2.0', () => {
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

    // Une intervention et son bloc réservé (déplacement, 2 créneaux,
    // déplacement), commencée le JOUR
    async function avecBloc(options: OptionsIntervention = {}) {
        const zone = await creerZone(t.prisma);
        const i = await creerIntervention(t.prisma, {
            ...options,
            datePrevue: instantDuJour(JOUR, DEBUT_BLOC + 30),
        });
        const bloc = await creerBlocReserve(t.prisma, {
            technicienId: i.technicienId,
            zoneId: zone.id,
            interventionId: i.id,
            jour: JOUR,
            debut: DEBUT_BLOC,
        });
        return { ...i, bloc };
    }

    const modifier = (
        id: string,
        corps: {
            statutAttendu: string;
            nouveauStatut: string;
            motif?: string;
        },
    ) =>
        request(serveur)
            .patch(`/api/admin/interventions/${id}/statut`)
            .set('Cookie', cookiesAdmin)
            .send(corps);

    const enBase = (id: string) =>
        t.prisma.intervention.findUniqueOrThrow({
            where: { id },
            select: {
                statut: true,
                commentaire_technicien: true,
                paiement: { select: { id: true } },
            },
        });

    // Les créneaux de l'intervention : statut et lien, dans l'ordre du bloc
    const creneauxDe = (bloc: string[]) =>
        Promise.all(
            bloc.map((id) =>
                t.prisma.creneau.findUniqueOrThrow({
                    where: { id },
                    select: { statut: true, intervention_id: true },
                }),
            ),
        );

    // Les ids d'un onglet de la supervision
    const idsOnglet = async (onglet: string) =>
        (
            (
                await request(serveur)
                    .get('/api/admin/interventions')
                    .query({ onglet, page: 1 })
                    .set('Cookie', cookiesAdmin)
                    .expect(200)
            ).body as { data: { id: string }[] }
        ).data.map((i) => i.id);

    // Appel réel de $transaction, pour l'envelopper dans un espion
    const transaction = (...args: unknown[]) =>
        (t.prisma.$transaction as (...a: unknown[]) => Promise<unknown>)(
            ...args,
        );

    it('CA01 — un statut changé depuis l’ouverture de l’écran est refusé avec « Ce statut vient d’être modifié », sans rien modifier [RG11]', async () => {
        // L'admin a ouvert l'écran sur une Planifiée ; elle est passée En
        // conflit entre-temps
        const i = await avecBloc({ statut: 'EnConflit' });

        const reponse = await modifier(i.id, {
            statutAttendu: 'Planifiee',
            nouveauStatut: 'EnConflit',
            motif: 'Client injoignable',
        }).expect(409);

        const corps = reponse.body as { message: string; code: string };
        expect(corps.message).toBe('Ce statut vient d’être modifié');
        expect(corps.code).toBe('STATUT_MODIFIE');
        const apres = await enBase(i.id);
        expect(apres.statut).toBe('EnConflit');
        expect(apres.commentaire_technicien).toBeNull();
    });

    it('CA02 — de deux modifications simultanées, une seule réussit ; une libération des créneaux pendant le retour en Planifiée le fait refuser [RG11]', async () => {
        // 1. Deux admins passent la même Planifiée En conflit en même temps
        const i = await avecBloc();
        const corps = {
            statutAttendu: 'Planifiee',
            nouveauStatut: 'EnConflit',
            motif: 'Dossier en suspens',
        };
        const reponses = await Promise.all([
            modifier(i.id, corps),
            modifier(i.id, corps),
        ]);
        expect(reponses.map((r) => r.status).sort()).toEqual([200, 409]);
        // Une seule trace : la seconde transaction n'a rien écrit
        const commentaire = (await enBase(i.id)).commentaire_technicien ?? '';
        expect(commentaire.split('\n')).toHaveLength(1);

        // 2. Écart E7 du 08/12/2026 : ses créneaux sont libérés juste avant
        //    la transaction du retour en Planifiée ; le statut, lui, n'a pas
        //    changé. L'écriture exige aussi que des créneaux restent.
        const c = await avecBloc({ statut: 'EnConflit' });
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (...args: unknown[]) => {
                await t.prisma.creneau.updateMany({
                    where: { intervention_id: c.id },
                    data: { statut: 'Libre', intervention_id: null },
                });
                return transaction(...args);
            });

        const refus = await modifier(c.id, {
            statutAttendu: 'EnConflit',
            nouveauStatut: 'Planifiee',
        }).expect(409);
        espion.mockRestore();

        expect((refus.body as { code: string }).code).toBe('STATUT_MODIFIE');
        const apres = await enBase(c.id);
        expect(apres.statut).toBe('EnConflit');
        expect(apres.commentaire_technicien).toBeNull();
    });

    it('CA03 — si une écriture échoue, rien n’est modifié : statut, créneaux, paiement et commentaire sont tout ou rien [RG11]', async () => {
        const i = await avecBloc({
            statut: 'Realisee',
            commentaireTechnicien: 'Texte existant',
        });
        await creerPaiement(t.prisma, i.id);
        const creneauxAvant = await creneauxDe(i.bloc);
        // Panne provoquée à la toute fin de la transaction : toutes ses
        // écritures ont eu lieu, puis l'exception les annule
        const espion = jest
            .spyOn(t.prisma, '$transaction')
            .mockImplementationOnce(async (fn: unknown) =>
                transaction(async (tx: unknown) => {
                    await (fn as (tx: unknown) => Promise<unknown>)(tx);
                    throw new Error('Panne simulée');
                }),
            );

        await modifier(i.id, {
            statutAttendu: 'Realisee',
            nouveauStatut: 'EnConflit',
            motif: 'Paiement contesté',
        }).expect(500);
        espion.mockRestore();

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('Realisee');
        expect(apres.commentaire_technicien).toBe('Texte existant');
        expect(apres.paiement).not.toBeNull();
        expect(await creneauxDe(i.bloc)).toEqual(creneauxAvant);
    });

    it('CA04 — une Planifiée passée En conflit avec un motif garde ses créneaux et entre dans Conflits ; sans motif, le passage est refusé [RG9]', async () => {
        // Sans motif, ou un motif fait seulement d'espaces (écart E3) : refusé
        const sans = await avecBloc();
        for (const motif of [undefined, '   ']) {
            await modifier(sans.id, {
                statutAttendu: 'Planifiee',
                nouveauStatut: 'EnConflit',
                motif,
            }).expect(400);
        }
        expect((await enBase(sans.id)).statut).toBe('Planifiee');

        const i = await avecBloc();
        const creneauxAvant = await creneauxDe(i.bloc);
        await modifier(i.id, {
            statutAttendu: 'Planifiee',
            nouveauStatut: 'EnConflit',
            motif: 'Client injoignable',
        }).expect(200);

        expect((await enBase(i.id)).statut).toBe('EnConflit');
        expect(await creneauxDe(i.bloc)).toEqual(creneauxAvant);
        expect(await idsOnglet('conflits')).toContain(i.id);
    });

    it('CA05 — une En conflit avec créneaux repassée Planifiée garde ses créneaux, quitte Conflits et revient dans Planifiés [RG2]', async () => {
        const i = await avecBloc({ statut: 'EnConflit' });
        const creneauxAvant = await creneauxDe(i.bloc);
        expect(await idsOnglet('conflits')).toContain(i.id);

        await modifier(i.id, {
            statutAttendu: 'EnConflit',
            nouveauStatut: 'Planifiee',
        }).expect(200);

        expect((await enBase(i.id)).statut).toBe('Planifiee');
        expect(await creneauxDe(i.bloc)).toEqual(creneauxAvant);
        expect(await idsOnglet('conflits')).not.toContain(i.id);
        expect(await idsOnglet('planifies')).toContain(i.id);
    });

    it('CA06 — un client qui a déjà 3 interventions planifiées voit la quatrième rétablie par l’admin [RG13]', async () => {
        const client = await creerUtilisateur(t.prisma, 'client');
        for (let n = 0; n < 3; n++) {
            await creerIntervention(t.prisma, { clientId: client.id });
        }
        const quatrieme = await avecBloc({
            statut: 'EnConflit',
            clientId: client.id,
        });

        await modifier(quatrieme.id, {
            statutAttendu: 'EnConflit',
            nouveauStatut: 'Planifiee',
        }).expect(200);

        expect((await enBase(quatrieme.id)).statut).toBe('Planifiee');
    });

    it('CA07 — une intervention dont l’heure de début est passée peut repasser Planifiée [RG13]', async () => {
        // Le bloc est le JOUR, déjà passé
        const i = await avecBloc({ statut: 'EnConflit' });

        await modifier(i.id, {
            statutAttendu: 'EnConflit',
            nouveauStatut: 'Planifiee',
        }).expect(200);

        expect((await enBase(i.id)).statut).toBe('Planifiee');
    });

    it('CA08 — une Réalisée non clôturée passée En conflit garde ses créneaux et son paiement, et quitte À clôturer [RG2]', async () => {
        const i = await avecBloc({ statut: 'Realisee' });
        const paiement = await creerPaiement(t.prisma, i.id);
        const creneauxAvant = await creneauxDe(i.bloc);
        expect(await idsOnglet('a-cloturer')).toContain(i.id);

        // Motif facultatif pour cette transition (RG9)
        await modifier(i.id, {
            statutAttendu: 'Realisee',
            nouveauStatut: 'EnConflit',
        }).expect(200);

        const apres = await enBase(i.id);
        expect(apres.statut).toBe('EnConflit');
        expect(apres.paiement).toEqual({ id: paiement.id });
        expect(await creneauxDe(i.bloc)).toEqual(creneauxAvant);
        expect(await idsOnglet('a-cloturer')).not.toContain(i.id);
    });

    it('CA09 — la trace est concaténée en tête du commentaire partagé : date, heure, « Admin », la transition et le motif s’il y en a un [RG10]', async () => {
        // Avec un motif
        const i = await avecBloc();
        await modifier(i.id, {
            statutAttendu: 'Planifiee',
            nouveauStatut: 'EnConflit',
            motif: 'Client injoignable',
        }).expect(200);
        const avecMotif = (await enBase(i.id)).commentaire_technicien ?? '';
        expect(avecMotif).toMatch(ENTREE_ADMIN);
        expect(avecMotif).toContain('de Planifiée vers En conflit');
        expect(avecMotif).toContain('Client injoignable');

        // Sans motif : la transition seule
        await modifier(i.id, {
            statutAttendu: 'EnConflit',
            nouveauStatut: 'Planifiee',
        }).expect(200);
        const premiere = (
            (await enBase(i.id)).commentaire_technicien ?? ''
        ).split('\n')[0];
        expect(premiere).toMatch(ENTREE_ADMIN);
        expect(premiere).toMatch(/de En conflit vers Planifiée\.?$/);
    });

    it('CA10 — le texte déjà présent dans le commentaire partagé est conservé tel quel [RG10]', async () => {
        const ancien =
            '01/11/2026 09:00 — Technicien : Vélo récupéré\n01/10/2026 18:00 — Système : Créée';
        const i = await avecBloc({ commentaireTechnicien: ancien });

        await modifier(i.id, {
            statutAttendu: 'Planifiee',
            nouveauStatut: 'EnConflit',
            motif: 'Client injoignable',
        }).expect(200);

        const apres = (await enBase(i.id)).commentaire_technicien ?? '';
        const [trace, ...reste] = apres.split('\n');
        expect(trace).toMatch(ENTREE_ADMIN);
        expect(reste.join('\n')).toBe(ancien);
    });
});
