import { Inject, Injectable } from '@nestjs/common';
import type { LimiteInterventionsResponseDto } from '../dto/output/limite-interventions-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';

/**
 * RG19 : un client ne peut pas avoir plus de 3 interventions Planifiées à la
 * fois. Partagée avec la garde de la confirmation (US-04).
 */
export const LIMITE_INTERVENTIONS_PLANIFIEES = 3;

/**
 * Compte les interventions Planifiées du client connecté, à l'entrée du
 * tunnel (US-01 « Prévenir le client qui a atteint sa limite 2.0 »). Seul le
 * statut Planifiée compte : En conflit, Réalisée et Annulée sont exclues par
 * la requête du repository (CA04, CA05). L'identifiant vient de la session,
 * jamais de la requête : un client ne compte que les siennes (CA08).
 */
@Injectable()
export class GetLimiteInterventionsUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(clientId: string): Promise<LimiteInterventionsResponseDto> {
        const planifiees = await this.repo.compterPlanifieesDuClient(clientId);
        return {
            planifiees,
            // « déjà trois » : la limite est atteinte à 3 (CA01)
            limiteAtteinte: planifiees >= LIMITE_INTERVENTIONS_PLANIFIEES,
        };
    }
}
