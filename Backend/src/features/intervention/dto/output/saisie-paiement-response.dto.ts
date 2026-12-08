import { ApiProperty } from '@nestjs/swagger';
import { MODES_PAIEMENT } from '../../../../shared/domain/paiement';

/**
 * Valeurs préremplies de la saisie du paiement (US-02 « Déclarer une
 * intervention réalisée 2.0 », écart E2 du 08/12/2026) : le paiement
 * existant, ou le prix figé et le jour de Paris ; et les modes proposés.
 */
export class SaisiePaiementResponseDto {
    @ApiProperty()
    montant!: number;

    // Null sans paiement existant : l'admin choisit
    @ApiProperty({ enum: MODES_PAIEMENT, nullable: true, type: String })
    mode!: string | null;

    @ApiProperty({ description: 'Jour de Paris, AAAA-MM-JJ' })
    dateEncaissement!: string;

    @ApiProperty({ enum: MODES_PAIEMENT, isArray: true })
    modesPaiement!: string[];
}
