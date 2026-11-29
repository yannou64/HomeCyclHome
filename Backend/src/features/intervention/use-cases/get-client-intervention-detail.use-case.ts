import {
    ForbiddenException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import type { InterventionClientDetailResponseDto } from '../dto/output/intervention-client-detail-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { versReponseClient } from './get-client-interventions.use-case';
import { motifDeRefus } from './annuler-intervention.use-case';

/**
 * Détail d'une intervention pour son client (US-01, CA11). RG1 (CA03) : une
 * intervention inexistante renvoie « introuvable », celle d'un autre client
 * est refusée.
 */
@Injectable()
export class GetClientInterventionDetailUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        interventionId: string,
        clientId: string,
    ): Promise<InterventionClientDetailResponseDto> {
        const detail =
            await this.repo.trouverDetailIntervention(interventionId);
        if (!detail) throw new NotFoundException('Intervention introuvable.');
        if (detail.clientId !== clientId) {
            throw new ForbiddenException(
                "Vous n'avez pas accès à cette intervention.",
            );
        }
        return {
            ...versReponseClient(detail),
            // RG11 : seulement ce que le client a joint lui-même
            commentaire: detail.commentaire,
            photos: detail.photos,
            // RG5 : l'écran n'affiche le bouton d'annulation que si le
            // serveur l'accepterait (même règle que l'annulation)
            annulable:
                motifDeRefus(detail.statut, detail.debut, new Date()) === null,
        };
    }
}
