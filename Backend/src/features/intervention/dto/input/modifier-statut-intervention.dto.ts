import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { StatutIntervention as STATUTS_INTERVENTION } from '../../../../generated/prisma/enums';
import type { StatutIntervention } from '../../../../generated/prisma/enums';

/**
 * Corps d'une transition demandée par l'admin (« (Admin) Modifier le statut
 * d'une intervention 2.0 »). Le paiement de Réalisée s'ajoutera avec l'US-02.
 */
export class ModifierStatutInterventionDto {
    // Le statut que l'admin voyait à l'ouverture de l'écran : l'écriture ne
    // s'applique que si la base contient encore ce statut (RG11)
    @ApiProperty({ enum: STATUTS_INTERVENTION })
    @IsEnum(STATUTS_INTERVENTION)
    statutAttendu!: StatutIntervention;

    @ApiProperty({ enum: STATUTS_INTERVENTION })
    @IsEnum(STATUTS_INTERVENTION)
    nouveauStatut!: StatutIntervention;

    // Obligatoire ou facultatif selon la transition (RG7, RG9) : contrôlé par
    // le use case. Espaces retirés : un motif fait seulement d'espaces devient
    // vide (écart du 08/12/2026, E3).
    @ApiPropertyOptional({ example: 'Client injoignable depuis une semaine.' })
    @IsOptional()
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsString()
    motif?: string;
}
