import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import {
    exigencesTransition,
    statutsPermis,
} from '../../../shared/domain/transitions-intervention';
import type { StatutsPermisResponseDto } from '../dto/output/statuts-permis-response.dto';

/**
 * Statuts proposés à l'ouverture de « Modifier le statut » (US-01 « Choisir
 * une transition permise 2.0 »). Le tableau des transitions est une règle
 * pure (shared/domain/transitions-intervention.ts) : ce use case lit l'état,
 * lui applique la règle à l'instant présent, et joint les exigences.
 */
@Injectable()
export class GetStatutsPermisUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(id: string): Promise<StatutsPermisResponseDto> {
        const etat = await this.repo.trouverEtatTransition(id);
        // CA02
        if (!etat) throw new NotFoundException('Intervention introuvable');

        return {
            statutActuel: etat.statut,
            statuts: statutsPermis(etat, new Date()).map((statut) => ({
                statut,
                ...exigencesTransition(etat.statut, statut),
            })),
        };
    }
}
