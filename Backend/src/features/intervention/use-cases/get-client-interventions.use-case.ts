import { Injectable, Inject } from '@nestjs/common';
import { finArrondie } from '../../../shared/domain/blocs';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
    type InterventionClient,
} from '../repositories/interventions.repository.interface';
import type {
    InterventionListItemResponseDto,
    StatutClient,
} from '../dto/output/intervention-list-item-response.dto';

/**
 * « Mes interventions » (US-01 « Consulter mes interventions 2.0 »). Le client
 * vient de la session : la liste ne contient que les siennes (RG1, CA02).
 */
@Injectable()
export class GetClientInterventionsUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        clientId: string,
    ): Promise<InterventionListItemResponseDto[]> {
        const interventions =
            await this.repo.getInterventionsByClientId(clientId);
        const maintenant = Date.now();

        // RG2 (CA04), tri fait par l'API (écart du 29/11/2026) : les à venir
        // (pas encore commencées) d'abord, de la plus proche à la plus
        // lointaine, puis les passées, de la plus récente à la plus ancienne
        const aVenir = interventions
            .filter((i) => i.debut.getTime() >= maintenant)
            .sort((a, b) => a.debut.getTime() - b.debut.getTime());
        const passees = interventions
            .filter((i) => i.debut.getTime() < maintenant)
            .sort((a, b) => b.debut.getTime() - a.debut.getTime());

        return [...aVenir, ...passees].map(versReponseClient);
    }
}

/**
 * Ce que le client voit d'une intervention, partagé par la liste et le
 * détail : statut client (RG4) et fin arrondie (RG2).
 */
export function versReponseClient(
    i: InterventionClient,
): InterventionListItemResponseDto {
    return {
        id: i.id,
        statut: statutClient(i.statut),
        debut: i.debut.toISOString(),
        // Début + N créneaux de 30 min : la durée arrondie, comme au tunnel
        fin: finArrondie(i.debut, i.dureeMinutes).toISOString(),
        forfait: i.forfait,
        prix: i.prix,
        cycle: i.cycle,
        adresse: i.adresse,
        technicienPrenom: i.technicienPrenom,
    };
}

// RG4 (CA08) : « En conflit » est un libellé interne, jamais montré au client
function statutClient(statut: InterventionClient['statut']): StatutClient {
    return statut === 'EnConflit' ? 'AReconfirmer' : statut;
}
