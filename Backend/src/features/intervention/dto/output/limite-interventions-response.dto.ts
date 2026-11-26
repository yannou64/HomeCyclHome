import { ApiProperty } from '@nestjs/swagger';

/**
 * Comptage demandé par le tunnel à son entrée (US-01 « Prévenir le client qui
 * a atteint sa limite 2.0 »). Le tunnel n'est pas bloqué : il affiche un
 * avertissement, la limite est appliquée à la confirmation (RG19).
 */
export class LimiteInterventionsResponseDto {
    @ApiProperty({ description: 'Interventions Planifiées du client' })
    planifiees!: number;

    @ApiProperty({ description: 'Vrai si le client ne peut plus réserver' })
    limiteAtteinte!: boolean;
}
