import type { IPlanningRepository } from '../repositories/planning.repository.interface';
import { GetCalendrierTechnicienUseCase } from './get-calendrier-technicien.use-case';

// L'écran de libération s'ouvre avec le calendrier du technicien, dont la
// route renvoie la date du jour à Paris : la page préremplit avec elle le
// début et la fin (écart du 08/12/2026, CA04). La date se calcule dans le
// fuseau d'exploitation, d'où l'horloge simulée.
describe('US-01 Définir la plage à libérer 2.0', () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA04 — renvoie aujourd’hui à Paris, date préremplie du début et de la fin [—]', async () => {
        // Mercredi 09/12/2026 à 0h30 à Paris : encore le 08/12 en UTC
        jest.useFakeTimers({ now: new Date('2026-12-08T23:30:00.000Z') });
        const repo: Pick<
            jest.Mocked<IPlanningRepository>,
            'trouverTechnicien' | 'trouverCreneauxEntre'
        > = {
            trouverTechnicien: jest.fn().mockResolvedValue({
                id: 'technicien-1',
                prenom: 'Léa',
                nom: 'Martin',
            }),
            trouverCreneauxEntre: jest.fn().mockResolvedValue([]),
        };
        const useCase = new GetCalendrierTechnicienUseCase(
            repo as unknown as IPlanningRepository,
        );

        const ecran = await useCase.execute('technicien-1');

        expect(ecran.aujourdHui).toBe('2026-12-09');
    });
});
