import { ApiProperty } from '@nestjs/swagger';
import {
    COULEURS_ZONE,
    type CouleurZone,
} from '../../../zones/dto/couleur-zone';

/**
 * Une zone de l'alerte « Couverture qui s'épuise » (« Consulter les alertes
 * du tableau de bord 2.0 », RG4, RG5).
 */
export class AdminStatsZoneAlerteResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    nom!: string;

    // Le nom de la couleur, jamais son code : l'interface fait la correspondance
    @ApiProperty({ enum: COULEURS_ZONE })
    couleur!: CouleurZone;

    // Dernier jour couvert (YYYY-MM-DD, jour de Paris), affiché « couverte
    // jusqu'au JJ/MM » ; null = « plus aucun créneau » (passé ou jamais)
    @ApiProperty({ type: String, nullable: true, example: '2026-11-10' })
    couverteJusquau!: string | null;
}

/** Les trois alertes, à zéro ou non : la page masque celles à zéro (RG8). */
export class AdminStatsAlertesResponseDto {
    @ApiProperty({ description: "Nombre d'interventions En conflit" })
    conflits!: number;

    @ApiProperty({
        type: [AdminStatsZoneAlerteResponseDto],
        description:
            "Zones actives à couverture qui s'épuise, déjà triées : « plus aucun créneau » d'abord, puis par date",
    })
    couverture!: AdminStatsZoneAlerteResponseDto[];

    @ApiProperty({
        description: "Nombre d'interventions Réalisées sans date de clôture",
    })
    aCloturer!: number;
}

/** Les trois chiffres clés (RG9). */
export class AdminStatsChiffresResponseDto {
    @ApiProperty({ description: "Nombre d'interventions Planifiées" })
    interventionsPlanifiees!: number;

    @ApiProperty({ description: 'Nombre de zones actives' })
    zonesActives!: number;

    @ApiProperty({ description: 'Nombre de techniciens au compte actif' })
    techniciensActifs!: number;
}

/** Le tableau de bord de l'admin : alertes en tête, puis chiffres clés. */
export class AdminStatsResponseDto {
    @ApiProperty({ type: AdminStatsAlertesResponseDto })
    alertes!: AdminStatsAlertesResponseDto;

    @ApiProperty({ type: AdminStatsChiffresResponseDto })
    chiffres!: AdminStatsChiffresResponseDto;
}
