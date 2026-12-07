import { ApiProperty } from '@nestjs/swagger';

/**
 * Réservation enregistrée (US-04) : de quoi afficher l'écran de fin et
 * envoyer les photos. Jamais le technicien (RG15).
 */
export class InterventionReserveeResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ example: 'Planifiee' })
    statut!: 'Planifiee';

    @ApiProperty({ example: '2026-06-02T06:30:00.000Z' })
    debut!: string;

    @ApiProperty({
        example: '2026-06-02T07:30:00.000Z',
        description: 'Fin arrondie (RG16)',
    })
    fin!: string;
}
