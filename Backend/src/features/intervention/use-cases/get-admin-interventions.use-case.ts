import { Injectable, Inject } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
    type GetAdminInterventionsParams,
} from '../repositories/interventions.repository.interface';
import type { PaginatedAdminInterventionsResponseDto } from '../dto/output/paginated-admin-interventions-response.dto';

// Les listes sont paginées par 20 (RG8) : une valeur fixe, pas un paramètre
export const TAILLE_PAGE_INTERVENTIONS = 20;

/**
 * Une page d'un onglet de la supervision (US-01 « Consulter les interventions
 * par onglet 2.0 »). Le contenu, le tri et les filtres sont faits par la base ;
 * le use case fixe la taille de page, fournit l'instant présent (tri de
 * « toutes ») et calcule les métadonnées de pagination.
 */
@Injectable()
export class GetAdminInterventionsUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        params: GetAdminInterventionsParams,
        maintenant: Date = new Date(),
    ): Promise<PaginatedAdminInterventionsResponseDto> {
        const { interventions, total } =
            await this.repo.findInterventionsOnglet({
                ...params,
                taille: TAILLE_PAGE_INTERVENTIONS,
                maintenant,
            });

        return {
            data: interventions,
            meta: {
                total,
                page: params.page,
                limit: TAILLE_PAGE_INTERVENTIONS,
                // Aucune intervention : 0 page, pas 1 (CA17). Math.ceil(0) = 0
                totalPages: Math.ceil(total / TAILLE_PAGE_INTERVENTIONS),
            },
        };
    }
}
