import { BadRequestException } from '@nestjs/common';
import type { LibererPlanningDto } from '../dto/input/liberer-planning.dto';
import type { IPlanningRepository } from '../repositories/planning.repository.interface';
import { ApercuLiberationUseCase } from './apercu-liberation.use-case';
import { instantDuJour } from '../../../shared/domain/jour-travail';

// Validation d'une plage à libérer par le use case : ce qui dépend de
// plusieurs valeurs ou de l'heure courante (passé, ordre, fin absente, plage
// vide, option « à partir de ce moment »). Ce qui est faux en soi (pas de
// 30 min, 7h00–20h00) est refusé par le DTO et testé en intégration :
// test/definir-plage-liberation.e2e-spec.ts.
describe('US-01 Définir la plage à libérer 2.0', () => {
    let repo: Pick<
        jest.Mocked<IPlanningRepository>,
        'technicienExiste' | 'compterPlage'
    >;
    let useCase: ApercuLiberationUseCase;

    // Horloge figée le mardi 08/12/2026 à 14h10 à Paris (13h10 UTC, heure
    // d'hiver) : un technicien blessé en début d'après-midi
    const MAINTENANT = new Date('2026-12-08T13:10:00.000Z');
    const JOUR = '2026-12-08';

    /** Une plage valide (14h30–18h00 le jour même), à surcharger. */
    function saisie(
        surcharge: Partial<LibererPlanningDto> = {},
    ): LibererPlanningDto {
        return {
            dateDebut: JOUR,
            heureDebut: 870, // 14h30
            dateFin: JOUR,
            heureFin: 1080, // 18h00
            ...surcharge,
        };
    }

    // Une plage acceptée : l'aperçu renvoie les nombres de l'avertissement
    const ACCEPTEE = { creneauxSupprimes: 7, interventionsTouchees: 1 };

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            technicienExiste: jest.fn().mockResolvedValue(true),
            compterPlage: jest
                .fn()
                .mockResolvedValue({ creneaux: 7, interventions: 1 }),
        };
        useCase = new ApercuLiberationUseCase(
            repo as unknown as IPlanningRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA08 — refuse un début antérieur à maintenant, dans le fuseau d’exploitation [RG2]', async () => {
        // 14h00 aujourd'hui : déjà commencé à 14h10, puis la veille
        for (const surcharge of [
            { heureDebut: 840 },
            { dateDebut: '2026-12-07', heureDebut: 900 },
        ]) {
            await expect(
                useCase.execute('technicien-1', saisie(surcharge)),
            ).rejects.toThrow(BadRequestException);
        }
        expect(repo.compterPlage).not.toHaveBeenCalled();
        // Témoin : 14h30, la prochaine demi-heure, est acceptée
        await expect(
            useCase.execute('technicien-1', saisie()),
        ).resolves.toEqual(ACCEPTEE);
    });

    it('CA09 — refuse une fin qui n’est pas strictement postérieure au début [RG3]', async () => {
        // Fin égale au début, fin plus tôt le même jour, fin la veille
        for (const surcharge of [
            { heureFin: 870 },
            { heureFin: 840 },
            { dateFin: '2026-12-07', heureFin: 1080 },
        ]) {
            await expect(
                useCase.execute('technicien-1', saisie(surcharge)),
            ).rejects.toThrow(BadRequestException);
        }
        // Témoin : une fin le lendemain matin est acceptée (plage continue)
        await expect(
            useCase.execute(
                'technicien-1',
                saisie({ dateFin: '2026-12-09', heureFin: 600 }),
            ),
        ).resolves.toEqual(ACCEPTEE);
    });

    it('CA10 — refuse une fin absente quand l’option est décochée [RG3]', async () => {
        // Fin entièrement absente, ou seulement l'une de ses deux parties
        for (const surcharge of [
            { dateFin: undefined, heureFin: undefined },
            { dateFin: undefined },
            { heureFin: undefined },
        ]) {
            await expect(
                useCase.execute(
                    'technicien-1',
                    saisie({ aPartirDeCeMoment: false, ...surcharge }),
                ),
            ).rejects.toThrow(BadRequestException);
        }
        expect(repo.compterPlage).not.toHaveBeenCalled();
    });

    it('CA11 — refuse une plage sans aucun créneau du technicien, avec un message clair [RG6]', async () => {
        repo.compterPlage.mockResolvedValue({ creneaux: 0, interventions: 0 });

        const refus = await useCase
            .execute('technicien-1', saisie())
            .catch((e: unknown) => e);

        expect(refus).toBeInstanceOf(BadRequestException);
        // Le message et un code, pour que l'écran réagisse sans comparer de
        // texte
        expect((refus as BadRequestException).getResponse()).toMatchObject({
            message:
                'Aucun créneau du technicien dans cette plage : rien à libérer.',
            code: 'PLAGE_VIDE',
        });
        // La plage comptée : du début (inclus) à la fin (exclue), en instants
        expect(repo.compterPlage).toHaveBeenCalledWith(
            'technicien-1',
            instantDuJour(JOUR, 870),
            instantDuJour(JOUR, 1080),
        );
    });

    it('CA12 — refuse l’option « à partir de ce moment » sans créneau à venir, avec le même message [RG6]', async () => {
        repo.compterPlage.mockResolvedValue({ creneaux: 0, interventions: 0 });

        const refus = await useCase
            .execute(
                'technicien-1',
                saisie({
                    aPartirDeCeMoment: true,
                    dateFin: undefined,
                    heureFin: undefined,
                }),
            )
            .catch((e: unknown) => e);

        expect(refus).toBeInstanceOf(BadRequestException);
        expect((refus as BadRequestException).getResponse()).toMatchObject({
            message:
                'Aucun créneau du technicien dans cette plage : rien à libérer.',
            code: 'PLAGE_VIDE',
        });
        // Sans fin : tous les créneaux à venir à partir du début
        expect(repo.compterPlage).toHaveBeenCalledWith(
            'technicien-1',
            instantDuJour(JOUR, 870),
            null,
        );
    });

    it('CA13 — ignore la fin transmise avec l’option « à partir de ce moment » [RG5]', async () => {
        // Une fin qui serait refusée (la veille du début) : ignorée, donc
        // aucun refus, et la plage est comptée sans fin
        await expect(
            useCase.execute(
                'technicien-1',
                saisie({
                    aPartirDeCeMoment: true,
                    dateFin: '2026-12-07',
                    heureFin: 600,
                }),
            ),
        ).resolves.toEqual(ACCEPTEE);
        expect(repo.compterPlage).toHaveBeenCalledWith(
            'technicien-1',
            instantDuJour(JOUR, 870),
            null,
        );
    });
});
