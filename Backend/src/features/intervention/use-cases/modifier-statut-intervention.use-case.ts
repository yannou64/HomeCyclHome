import {
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { refusTransition } from '../../../shared/domain/transitions-intervention';
import type { ModifierStatutInterventionDto } from '../dto/input/modifier-statut-intervention.dto';

/**
 * Transition de statut demandée par l'admin (« (Admin) Modifier le statut
 * d'une intervention 2.0 »). Le serveur ne fait pas confiance à l'écran : il
 * relit l'état et refuse toute transition absente du tableau (RG3, RG4), avec
 * la même règle que celle qui a choisi les statuts proposés.
 *
 * US-01 : les refus. L'écriture (transaction conditionnelle, trace) arrive
 * avec l'US-04, et la route PATCH avec elle.
 */
@Injectable()
export class ModifierStatutInterventionUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        id: string,
        dto: ModifierStatutInterventionDto,
    ): Promise<void> {
        const etat = await this.repo.trouverEtatTransition(id);
        if (!etat) throw new NotFoundException('Intervention introuvable');

        // CA10 à CA13 : un refus porte un code, pour que l'écran réagisse
        // sans comparer de message (getApiErrorCode côté frontend)
        const refus = refusTransition(etat, dto.nouveauStatut, new Date());
        if (refus) throw new ConflictException(refus);
    }
}
