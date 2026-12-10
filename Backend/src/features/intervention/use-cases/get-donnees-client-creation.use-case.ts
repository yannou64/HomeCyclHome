import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { DonneesClientCreationResponseDto } from '../dto/output/donnees-client-creation-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';

/**
 * Le client choisi, ses adresses et ses cycles (US-01 « Préparer une
 * intervention pour un client 2.0 », RG4) : les seules valeurs que le
 * formulaire propose (CA11). Des listes vides : l'écran affiche le message
 * bloquant (CA12, manuel). Les forfaits viennent de `GET /forfaits`, la
 * liste du tunnel de réservation (CA13).
 */
@Injectable()
export class GetDonneesClientCreationUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(clientId: string): Promise<DonneesClientCreationResponseDto> {
        const donnees = await this.repo.trouverDonneesClient(clientId);
        if (!donnees) throw new NotFoundException('Client introuvable.');
        return donnees;
    }
}
