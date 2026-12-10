import type { IAdminStatsRepository } from '../repositories/admin-stats.repository.interface';
import type { IPlanningRepository } from '../../planning/repositories/planning.repository.interface';
import type { GetCompteursInterventionsUseCase } from '../../intervention/use-cases/get-compteurs-interventions.use-case';
import { instantDuJour } from '../../../shared/domain/jour-travail';
import { GetAdminStatsUseCase } from './get-admin-stats.use-case';

// Logique propre au tableau de bord : la règle des 15 jours, le libellé de
// chaque zone et leur tri. Les chiffres eux-mêmes viennent des pages sources
// (RG10) : ici, on simule le compteur des onglets et le dernier créneau de
// chaque zone. Ce qui dépend des requêtes SQL (zone inactive écartée, statut
// indifférent, égalité avec les compteurs) est prouvé en intégration.

// « Aujourd'hui » figé au 03/11/2026, 10h à Paris (heure d'hiver, UTC+1),
// la date des exemples chiffrés de la note.
const MAINTENANT = new Date('2026-11-03T09:00:00.000Z');

// Un créneau à 10h00 (600 minutes d'horloge) un jour de Paris
const a10h = (jour: string) => instantDuJour(jour, 600);

type Zone = { id: string; nom: string; couleur: 'Rouge' | 'Bleu' | 'Vert' };

describe('US-01 Afficher les alertes et les chiffres clés 2.0', () => {
    let repo: jest.Mocked<IAdminStatsRepository>;
    let planning: jest.Mocked<Pick<IPlanningRepository, 'derniersCreneaux'>>;
    let compteurs: jest.Mocked<
        Pick<GetCompteursInterventionsUseCase, 'execute'>
    >;
    let useCase: GetAdminStatsUseCase;

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverZonesActives: jest.fn(),
            compterTechniciensActifs: jest.fn().mockResolvedValue(0),
        };
        planning = { derniersCreneaux: jest.fn() };
        compteurs = {
            execute: jest
                .fn()
                .mockResolvedValue({ conflits: 0, planifies: 0, aCloturer: 0 }),
        };
        useCase = new GetAdminStatsUseCase(repo, compteurs, planning);
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    // Prépare des zones actives et le début de leur dernier créneau
    // (absent de la Map = la zone n'a jamais eu de créneau)
    const donne = (zones: Zone[], derniers: Record<string, Date>) => {
        repo.trouverZonesActives.mockResolvedValue(zones);
        planning.derniersCreneaux.mockResolvedValue({
            parTechnicien: new Map(),
            parZone: new Map(Object.entries(derniers)),
        });
    };

    const zone = (id: string, couleur: Zone['couleur'] = 'Rouge'): Zone => ({
        id,
        nom: `Zone ${id}`,
        couleur,
    });

    const couverture = async () => (await useCase.execute()).alertes.couverture;

    it("CA05 — le 03/11, une zone dont le dernier créneau est le 10/11 est listée « couverte jusqu'au 10/11 » [RG4, RG5]", async () => {
        donne([zone('a')], { a: a10h('2026-11-10') });

        // Le jour est renvoyé en JourCalendaire ; la page l'affiche en JJ/MM
        expect(await couverture()).toEqual([
            {
                id: 'a',
                nom: 'Zone a',
                couleur: 'Rouge',
                couverteJusquau: '2026-11-10',
            },
        ]);
    });

    it('CA06 — le 03/11, une zone dont le dernier créneau est le 17/11 est listée [RG4]', async () => {
        // 17/11 < 03/11 + 15 jours (18/11) : signalée
        donne([zone('a')], { a: a10h('2026-11-17') });

        expect((await couverture()).map((z) => z.id)).toEqual(['a']);
    });

    it("CA07 — le 03/11, une zone dont le dernier créneau est le 18/11 ou plus tard n'est pas listée [RG4]", async () => {
        donne([zone('a'), zone('b')], {
            a: a10h('2026-11-18'),
            b: a10h('2026-12-20'),
        });

        expect(await couverture()).toEqual([]);
    });

    it("CA08 — une zone dont le dernier créneau est passé, ou qui n'a jamais eu de créneau, est listée « plus aucun créneau » [RG4, RG5]", async () => {
        // a : dernier créneau la veille ; b : aucun créneau ;
        // c : dernier créneau aujourd'hui à 8h, déjà passé dans la journée,
        // reste « couverte jusqu'au 03/11 » (écart E2 du 10/12/2026)
        donne([zone('a'), zone('b'), zone('c')], {
            a: a10h('2026-11-02'),
            c: instantDuJour('2026-11-03', 480),
        });

        const resultat = await couverture();

        expect(resultat).toHaveLength(3);
        expect(resultat.find((z) => z.id === 'a')?.couverteJusquau).toBeNull();
        expect(resultat.find((z) => z.id === 'b')?.couverteJusquau).toBeNull();
        expect(resultat.find((z) => z.id === 'c')?.couverteJusquau).toBe(
            '2026-11-03',
        );
    });

    it('CA11 — chaque zone listée a sa couleur et son nom, « plus aucun créneau » en premier, puis de la date la plus proche à la plus lointaine [RG5]', async () => {
        donne(
            [
                zone('loin', 'Vert'),
                zone('proche', 'Bleu'),
                zone('jamais', 'Rouge'),
                zone('passee', 'Bleu'),
            ],
            {
                loin: a10h('2026-11-15'),
                proche: a10h('2026-11-05'),
                passee: a10h('2026-10-20'),
            },
        );

        const resultat = await couverture();

        // Les deux « plus aucun créneau » d'abord (entre elles : par nom),
        // puis le 05/11, puis le 15/11
        expect(resultat.map((z) => z.id)).toEqual([
            'jamais',
            'passee',
            'proche',
            'loin',
        ]);
        expect(resultat[3]).toMatchObject({
            nom: 'Zone loin',
            couleur: 'Vert',
        });
    });

    it("CA12 — le jour d'un créneau à 00h30 heure locale est celui du fuseau d'exploitation, pas celui de l'UTC [RG4]", async () => {
        // Exemple de l'écart E1 du 10/12/2026 : 18/11 à 00h30 à Paris =
        // 17/11 à 23h30 UTC. Dans le fuseau, le jour est le 18/11 : non
        // listée. Un calcul en UTC lirait le 17/11 et la listerait.
        const creneau = instantDuJour('2026-11-18', 30);
        expect(creneau.toISOString()).toBe('2026-11-17T23:30:00.000Z');
        donne([zone('a')], { a: creneau });

        expect(await couverture()).toEqual([]);
    });
});
