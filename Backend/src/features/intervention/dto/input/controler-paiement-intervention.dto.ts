import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsBoolean,
    IsDefined,
    IsOptional,
    IsString,
    ValidateNested,
} from 'class-validator';
import { PaiementTransitionInputDto } from './modifier-statut-intervention.dto';

/**
 * Corps d'un « Enregistrer » sur le bloc paiement de la fiche (« (Admin)
 * Contrôler le paiement et clôturer une intervention 2.0 »).
 *
 * Le paiement reprend la forme et les validations de la déclaration par
 * l'admin (RG4 : « les mêmes validations ») : montant ≥ 0 au centime, mode de
 * l'énumération, date au format AAAA-MM-JJ. La présence de la date et son
 * caractère non futur se contrôlent dans le use case, qui connaît l'horloge.
 */
export class ControlerPaiementInterventionDto {
    // Toujours envoyé, même inchangé : le serveur compare lui-même (RG6)
    @ApiProperty({ type: () => PaiementTransitionInputDto })
    @IsDefined({ message: 'Le paiement est obligatoire.' })
    @ValidateNested()
    @Type(() => PaiementTransitionInputDto)
    paiement!: PaiementTransitionInputDto;

    // La case « Clôturer » (RG7) ; absente ou fausse : l'intervention reste
    // non clôturée, dans « À clôturer » (RG9)
    @ApiPropertyOptional({ default: false })
    @IsOptional()
    @IsBoolean()
    cloturer?: boolean;

    // Exigée par le use case si le montant (corrigé) diffère du prix figé
    // (RG8) ; un texte fait d'espaces compte comme vide
    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    justification?: string;
}
