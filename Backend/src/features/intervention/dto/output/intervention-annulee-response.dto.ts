import { ApiProperty } from '@nestjs/swagger';

/** Résultat d'une annulation par le client (US-03). */
export class InterventionAnnuleeResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ example: 'Annulee' })
    statut!: 'Annulee';
}
