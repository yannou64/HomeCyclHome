import { Injectable, Inject } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import type { CompteursInterventionsResponseDto } from '../dto/output/compteurs-interventions-response.dto';

/**
 * Compteurs des onglets Conflits, Planifiés et À clôturer (RG2). Le compteur
 * des conflits est la seule définition du chiffre que l'alerte du tableau de
 * bord reprendra (écart du 07/12/2026, option A).
 */
@Injectable()
export class GetCompteursInterventionsUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    execute(): Promise<CompteursInterventionsResponseDto> {
        return this.repo.compterParOnglet();
    }
}
