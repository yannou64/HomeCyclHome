import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
    IsEnum,
    IsIn,
    IsNumber,
    IsOptional,
    IsString,
    Matches,
    Min,
    ValidateNested,
} from 'class-validator';
import { StatutIntervention as STATUTS_INTERVENTION } from '../../../../generated/prisma/enums';
import type { StatutIntervention } from '../../../../generated/prisma/enums';
import {
    MODES_PAIEMENT,
    type ModePaiement,
} from '../../../../shared/domain/paiement';

// Un jour calendaire AAAA-MM-JJ (mois 01–12, jour 01–31)
const JOUR = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * Paiement saisi pour un passage en Réalisée (RG5). La forme se contrôle ici
 * (CA05, CA06) ; la présence du paiement et de sa date, et la date non
 * future, se contrôlent dans le use case, qui connaît la transition et
 * l'horloge.
 */
export class PaiementTransitionInputDto {
    // Montant encaissé : zéro accepté, jamais négatif ; au centime près
    @ApiProperty({ example: 59 })
    @IsNumber(
        { maxDecimalPlaces: 2 },
        { message: 'Le montant encaissé est obligatoire, au centime près.' },
    )
    @Min(0, { message: 'Le montant encaissé ne peut pas être négatif.' })
    montant!: number;

    @ApiProperty({ enum: MODES_PAIEMENT })
    @IsIn(MODES_PAIEMENT, { message: 'Le mode de paiement est inconnu.' })
    mode!: ModePaiement;

    // Jour de Paris ; obligatoire et jamais futur (contrôlé par le use case)
    @ApiPropertyOptional({ example: '2027-03-11' })
    @IsOptional()
    @Matches(JOUR, {
        message: "La date d'encaissement est au format AAAA-MM-JJ.",
    })
    dateEncaissement?: string;
}

/**
 * Corps d'une transition demandée par l'admin (« (Admin) Modifier le statut
 * d'une intervention 2.0 »).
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

    // Exigé pour Réalisée seulement (RG5) : contrôlé par le use case
    @ApiPropertyOptional({ type: () => PaiementTransitionInputDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => PaiementTransitionInputDto)
    paiement?: PaiementTransitionInputDto;
}
