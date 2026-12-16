import type { StatutIntervention } from '../../../generated/prisma/enums';
import type {
    IInterventionsRepository,
    LigneActivite,
} from '../../intervention/repositories/interventions.repository.interface';
import {
    instantDuJour,
    type JourCalendaire,
} from '../../../shared/domain/jour-travail';
import { GetActiviteMoisUseCase } from './get-activite-mois.use-case';

// Logique propre au tableau de bord : compter, sommer, grouper par jour.
// Les interventions du mois sont simulées. Ce qui dépend de la requête SQL
// (bornes du mois en instants, filtre sur la date prévue, égalité avec la
// liste « Toutes », montants lus en base) est prouvé en intégration
// (test/activite-mois.e2e-spec.ts). CA11 à CA15 sont vérifiés à l'écran :
// repères *(manuel)* de la note.

// « Aujourd'hui » figé au 15/12/2026, 12h00 à Paris (UTC+1), la date des
// exemples chiffrés de la note
const MAINTENANT = new Date('2026-12-15T11:00:00.000Z');

// Une intervention du mois : statut, jour et heure de Paris (minutes
// d'horloge, 10h00 par défaut), puis ce qui varie d'un critère à l'autre
function ligne(
    statut: StatutIntervention,
    jour: JourCalendaire = '2026-12-10',
    options: Partial<Omit<LigneActivite, 'statut' | 'datePrevue'>> & {
        minutes?: number;
    } = {},
): LigneActivite {
    const { minutes = 600, ...reste } = options;
    return {
        statut,
        datePrevue: instantDuJour(jour, minutes),
        cloturee: false,
        prixFige: 59,
        montantEncaisse: null,
        ...reste,
    };
}

describe("US-03 Afficher l'activité et le chiffre d'affaires du mois 2.0", () => {
    let repo: jest.Mocked<Pick<IInterventionsRepository, 'trouverActivite'>>;
    let useCase: GetActiviteMoisUseCase;

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = { trouverActivite: jest.fn().mockResolvedValue([]) };
        useCase = new GetActiviteMoisUseCase(repo);
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA03 — 2 Planifiées, 1 En conflit, 3 Réalisées dont 2 clôturées et 1 Annulée : Total 7, Planifiées 2, Clôturées 2, Annulées 1 [RG14]', async () => {
        repo.trouverActivite.mockResolvedValue([
            ligne('Planifiee'),
            ligne('Planifiee'),
            ligne('EnConflit'),
            ligne('Realisee', '2026-12-03', { cloturee: true }),
            ligne('Realisee', '2026-12-04', { cloturee: true }),
            ligne('Realisee', '2026-12-05'),
            ligne('Annulee'),
        ]);

        const { activite } = await useCase.execute();

        // Les trois derniers ne font pas la somme du total : l'En conflit
        // et la Réalisée non clôturée n'ont pas de compteur propre
        expect(activite).toEqual({
            total: 7,
            planifiees: 2,
            cloturees: 2,
            annulees: 1,
        });
    });

    it('CA05 — un mois sans aucune intervention : les quatre compteurs valent 0 et le chiffre d’affaires 0 € [RG14, RG15]', async () => {
        const reponse = await useCase.execute();

        expect(reponse.activite).toEqual({
            total: 0,
            planifiees: 0,
            cloturees: 0,
            annulees: 0,
        });
        expect(reponse.chiffreAffaires).toEqual({ reel: 0, previsionnel: 0 });
    });

    it('CA07 — Réalisée clôturée 45 €, Réalisée non clôturée 30 €, Annulée qui garde 20 € et une En conflit : le réel vaut 75 € [RG15]', async () => {
        repo.trouverActivite.mockResolvedValue([
            ligne('Realisee', '2026-12-03', {
                cloturee: true,
                montantEncaisse: 45,
            }),
            ligne('Realisee', '2026-12-04', { montantEncaisse: 30 }),
            // Payée puis annulée : son paiement n'entre pas dans le réel
            ligne('Annulee', '2026-12-05', { montantEncaisse: 20 }),
            ligne('EnConflit'),
        ]);

        const { chiffreAffaires } = await useCase.execute();

        expect(chiffreAffaires.reel).toBe(75);
    });

    it('CA09 — décembre : 31 jours du 01/12 au 31/12, un jour sans intervention à 0, Planifiées, En conflit et Réalisées par jour, sans les Annulées [RG16]', async () => {
        repo.trouverActivite.mockResolvedValue([
            ligne('Planifiee', '2026-12-02'),
            ligne('EnConflit', '2026-12-02'),
            ligne('Realisee', '2026-12-10', { cloturee: true }),
            ligne('Realisee', '2026-12-10'),
            // Exclue de l'histogramme, même un jour qui a d'autres bâtons
            ligne('Annulee', '2026-12-10'),
        ]);

        const { mois, aujourdhui, histogramme } = await useCase.execute();

        // Le mois en cours, en jours de Paris, est celui qui est lu
        expect(mois).toEqual({ du: '2026-12-01', au: '2026-12-31' });
        // RG16 : le jour du repère « Aujourd'hui », renvoyé par le serveur
        // dans le fuseau d'exploitation (horloge figée au 15/12 à midi)
        expect(aujourdhui).toBe('2026-12-15');
        expect(repo.trouverActivite).toHaveBeenCalledWith(
            '2026-12-01',
            '2026-12-31',
        );

        expect(histogramme).toHaveLength(31);
        expect(histogramme[0].jour).toBe('2026-12-01');
        expect(histogramme[30].jour).toBe('2026-12-31');
        const jour = (j: string) => histogramme.find((h) => h.jour === j);
        expect(jour('2026-12-01')).toEqual({
            jour: '2026-12-01',
            planifiees: 0,
            enConflit: 0,
            realisees: 0,
        });
        expect(jour('2026-12-02')).toEqual({
            jour: '2026-12-02',
            planifiees: 1,
            enConflit: 1,
            realisees: 0,
        });
        expect(jour('2026-12-10')).toEqual({
            jour: '2026-12-10',
            planifiees: 0,
            enConflit: 0,
            realisees: 2,
        });
    });

    it('CA10 — une intervention prévue le 01/12 à 00h30 heure locale compte le 01/12, pas le 30/11 [RG13, RG16]', async () => {
        // 01/12 à 00h30 à Paris = 30/11 à 23h30 UTC : un calcul de jour en
        // UTC la placerait la veille, hors du mois
        repo.trouverActivite.mockResolvedValue([
            ligne('Planifiee', '2026-12-01', { minutes: 30 }),
        ]);

        const { histogramme } = await useCase.execute();

        expect(histogramme[0]).toEqual({
            jour: '2026-12-01',
            planifiees: 1,
            enConflit: 0,
            realisees: 0,
        });
        expect(histogramme.some((h) => h.jour === '2026-11-30')).toBe(false);
    });
});
