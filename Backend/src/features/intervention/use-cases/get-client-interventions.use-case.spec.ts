import type {
    IInterventionsRepository,
    InterventionClient,
} from '../repositories/interventions.repository.interface';
import { GetClientInterventionsUseCase } from './get-client-interventions.use-case';

// Le tri dépend de l'instant présent : il est fait par l'API (écart du
// 29/11/2026) et testé ici avec une horloge simulée. Les autres critères de
// l'US sont testés sur PostgreSQL : test/consulter-mes-interventions.e2e-spec.ts.

// Horloge figée : le 10/06/2026 à 12h00 à Paris (10h00 UTC)
const MAINTENANT = new Date('2026-06-10T10:00:00.000Z');

// Une intervention du client, ne différant que par son début
function intervention(id: string, debut: string): InterventionClient {
    return {
        id,
        statut: 'Planifiee',
        debut: new Date(debut),
        dureeMinutes: 60,
        forfait: 'Révision',
        prix: 59,
        cycle: 'Mon vélo',
        adresse: {
            numero: null,
            rue: 'Rue',
            codePostal: '69003',
            ville: 'Lyon',
        },
        technicienPrenom: 'Karim',
    };
}

describe('US-01 Consulter mes interventions 2.0', () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA04 — les interventions à venir viennent d’abord, de la plus proche à la plus lointaine, puis les passées, de la plus récente à la plus ancienne [RG2]', async () => {
        jest.useFakeTimers({ now: MAINTENANT });
        // Livrées dans le désordre par le repository
        const repo = {
            getInterventionsByClientId: jest
                .fn()
                .mockResolvedValue([
                    intervention('passee-ancienne', '2026-05-01T08:00:00.000Z'),
                    intervention(
                        'a-venir-lointaine',
                        '2026-07-01T08:00:00.000Z',
                    ),
                    intervention('passee-recente', '2026-06-10T09:00:00.000Z'),
                    intervention('a-venir-proche', '2026-06-10T10:00:00.000Z'),
                    intervention('a-venir-moyenne', '2026-06-15T08:00:00.000Z'),
                ]),
        };
        const useCase = new GetClientInterventionsUseCase(
            repo as unknown as IInterventionsRepository,
        );

        const liste = await useCase.execute('client-1');

        // 10h00 UTC pile = maintenant : à venir (elle n'a pas commencé)
        expect(liste.map((i) => i.id)).toEqual([
            'a-venir-proche',
            'a-venir-moyenne',
            'a-venir-lointaine',
            'passee-recente',
            'passee-ancienne',
        ]);
    });
});
