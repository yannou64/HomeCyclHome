import { Inject, Injectable } from '@nestjs/common';
import { aujourdHui, jourTravail } from '../../../shared/domain/jour-travail';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
    type InterventionTechnicien,
} from '../repositories/interventions.repository.interface';
import type {
    InterventionTechnicienListItemResponseDto,
    TechnicienInterventionsResponseDto,
} from '../dto/output/technicien-interventions-response.dto';

/**
 * « Mes interventions » du technicien (US-01 « Consulter la liste de mes
 * interventions 2.0 »). Le technicien vient de la session : la liste ne
 * contient que les siennes (RG3), et le repository ne lit que les Planifiées
 * (RG4). Ce use case classe et trie (RG5, écart du 09/12/2026) et calcule le
 * repère (RG7). Il ne modifie rien (RG13).
 */
@Injectable()
export class GetTechnicienInterventionsUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        technicienId: string,
    ): Promise<TechnicienInterventionsResponseDto> {
        const interventions =
            await this.repo.listerPlanifieesDuTechnicien(technicienId);

        // Le jour se calcule dans le fuseau d'exploitation, jamais en UTC
        // (CA10). Deux jours « YYYY-MM-DD » se comparent comme des chaînes.
        const jour = aujourdHui(new Date());

        // Un seul tri, par début croissant, sert les trois sections : Non
        // traitées de la plus ancienne à la plus récente (CA07), Aujourd'hui
        // par heure (CA08), À venir par date et heure (CA09)
        const triees = [...interventions].sort(
            (a, b) => a.debut.getTime() - b.debut.getTime(),
        );

        const sections: TechnicienInterventionsResponseDto = {
            nonTraitees: [],
            aujourdhui: [],
            aVenir: [],
        };
        for (const i of triees) {
            const jourIntervention = jourTravail(i.debut);
            if (jourIntervention < jour) {
                // Card très minimaliste, jamais de repère (CA14)
                sections.nonTraitees.push(versCard(i, false));
            } else if (jourIntervention === jour) {
                // Du jour, même si l'heure est passée (CA08)
                sections.aujourdhui.push(versCard(i, aUnRepere(i)));
            } else {
                sections.aVenir.push(versCard(i, aUnRepere(i)));
            }
        }
        return sections;
    }
}

// RG7 : un seul repère, que le client ait joint un commentaire, des photos
// ou les deux (CA13)
function aUnRepere(i: InterventionTechnicien): boolean {
    return i.aCommentaire || i.nbPhotos > 0;
}

function versCard(
    i: InterventionTechnicien,
    repere: boolean,
): InterventionTechnicienListItemResponseDto {
    return {
        id: i.id,
        debut: i.debut.toISOString(),
        forfait: i.forfait,
        zone: i.zone,
        client: i.client,
        cycle: i.cycle,
        repere,
    };
}
