import { ApiProperty } from '@nestjs/swagger';
import { StatutIntervention as STATUTS_INTERVENTION } from '../../../../generated/prisma/enums';
import type { StatutIntervention } from '../../../../generated/prisma/enums';

// Statuts que l'admin peut choisir pour une intervention (US-01 « Choisir
// une transition permise 2.0 »), avec ce que chacun exige (écart du
// 08/12/2026, E1) : l'écran n'a rien à calculer.

/** Un statut proposé et ses exigences. */
export class StatutPermisResponseDto {
    @ApiProperty({ enum: STATUTS_INTERVENTION })
    statut!: StatutIntervention;

    // Annulée (RG7), Planifiée vers En conflit (RG9)
    @ApiProperty()
    motifObligatoire!: boolean;

    // Réalisée (RG5)
    @ApiProperty()
    paiementRequis!: boolean;
}

export class StatutsPermisResponseDto {
    // Le statut lu à l'ouverture : l'écran le renvoie comme statut attendu,
    // pour que le serveur refuse si l'intervention a changé entre-temps (RG11)
    @ApiProperty({ enum: STATUTS_INTERVENTION })
    statutActuel!: StatutIntervention;

    // Jamais le statut actuel (RG4) ; vide pour une Annulée ou une clôturée
    @ApiProperty({ type: () => [StatutPermisResponseDto] })
    statuts!: StatutPermisResponseDto[];
}
