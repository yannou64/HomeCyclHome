import { ApiProperty } from '@nestjs/swagger';
import { MODES_PAIEMENT } from '../../../../shared/domain/paiement';

/**
 * Ce dont l'écran « Déclarer le paiement » a besoin (US-01 « Saisir le
 * paiement de l'intervention 2.0 », RG3) : le prix figé, affiché en lecture
 * seule et repris pour préremplir le montant encaissé, et les modes proposés.
 */
export class SaisieDeclarationResponseDto {
    @ApiProperty({ example: 59 })
    prix!: number;

    @ApiProperty({ enum: MODES_PAIEMENT, isArray: true })
    modesPaiement!: string[];
}
