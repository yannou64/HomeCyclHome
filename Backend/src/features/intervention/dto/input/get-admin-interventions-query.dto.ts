import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Matches, Min } from 'class-validator';

// Les quatre onglets de la supervision (US-01 « Consulter les interventions
// par onglet 2.0 ») et les quatre statuts d'une intervention.
export const ONGLETS_INTERVENTIONS = [
    'conflits',
    'planifies',
    'a-cloturer',
    'toutes',
] as const;
export type OngletInterventions = (typeof ONGLETS_INTERVENTIONS)[number];

const STATUTS = ['Planifiee', 'Realisee', 'Annulee', 'EnConflit'] as const;

// Un jour de Paris, AAAA-MM-JJ (même format que la journée pivot du planning)
const JOUR = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * Paramètres d'URL de la liste des interventions de l'admin.
 * La taille de page n'est pas un paramètre : elle est fixée à 20 par le use case.
 * Les filtres ne s'appliquent qu'à l'onglet « toutes » (RG9) ; ailleurs ils
 * sont ignorés.
 */
export class GetAdminInterventionsQueryDto {
    // Conflits par défaut : l'onglet sélectionné à l'ouverture
    @ApiPropertyOptional({ enum: ONGLETS_INTERVENTIONS, default: 'conflits' })
    @IsOptional()
    @IsIn(ONGLETS_INTERVENTIONS)
    onglet: OngletInterventions = 'conflits';

    @ApiPropertyOptional({ default: 1 })
    @IsOptional()
    @Type(() => Number) // l'URL transmet du texte : « 2 » devient 2
    @IsInt()
    @Min(1)
    page: number = 1;

    @ApiPropertyOptional({ enum: STATUTS })
    @IsOptional()
    @IsIn(STATUTS)
    statut?: (typeof STATUTS)[number];

    @ApiPropertyOptional()
    @IsOptional()
    @IsUUID()
    technicienId?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsUUID()
    zoneId?: string;

    // Période, bornes incluses, en jours de Paris (écart du 07/12/2026)
    @ApiPropertyOptional({ example: '2027-03-01' })
    @IsOptional()
    @Matches(JOUR, { message: 'La date de début est au format AAAA-MM-JJ.' })
    du?: string;

    @ApiPropertyOptional({ example: '2027-03-31' })
    @IsOptional()
    @Matches(JOUR, { message: 'La date de fin est au format AAAA-MM-JJ.' })
    au?: string;
}
