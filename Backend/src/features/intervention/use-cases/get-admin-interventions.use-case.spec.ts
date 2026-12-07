import { GetAdminInterventionsUseCase } from './get-admin-interventions.use-case';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';

// Logique du use case des onglets : le calcul des métadonnées de pagination.
// Le contenu, le tri, les filtres et la pagination réelle sont faits par la
// requête SQL : ils sont testés en intégration (test/superviser-onglets.e2e-spec.ts).

describe('US-01 Consulter les interventions par onglet 2.0', () => {
    let useCase: GetAdminInterventionsUseCase;
    // Faux repository : seule la méthode des onglets est appelée
    let repo: { findInterventionsOnglet: jest.Mock };

    beforeEach(() => {
        repo = { findInterventionsOnglet: jest.fn() };
        useCase = new GetAdminInterventionsUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    it('CA17 — sans aucune intervention, le total et le nombre de pages valent 0 [RG8]', async () => {
        repo.findInterventionsOnglet.mockResolvedValue({
            interventions: [],
            total: 0,
        });

        const resultat = await useCase.execute({ onglet: 'toutes', page: 1 });

        expect(resultat.data).toEqual([]);
        // 20 par page (RG8), quelle que soit la demande
        expect(resultat.meta).toEqual({
            total: 0,
            page: 1,
            limit: 20,
            totalPages: 0,
        });
    });
});
