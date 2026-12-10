import { Inject, Injectable } from '@nestjs/common';
import type { ClientCreationResponseDto } from '../dto/output/client-creation-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';

// Assez pour retrouver un client au téléphone ; au-delà, l'admin précise
const RESULTATS_MAX = 10;

/**
 * Recherche d'un client existant par l'admin (US-01 « Préparer une
 * intervention pour un client 2.0 », RG2). Les deux caractères minimum sont
 * exigés par le DTO (CA07) ; une liste vide est « aucun résultat ».
 */
@Injectable()
export class RechercherClientsCreationUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    execute(recherche: string): Promise<ClientCreationResponseDto[]> {
        return this.repo.rechercherClients(recherche, RESULTATS_MAX);
    }
}
