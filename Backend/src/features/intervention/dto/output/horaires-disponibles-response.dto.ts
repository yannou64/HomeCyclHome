import { ApiProperty } from '@nestjs/swagger';

/**
 * Un horaire proposé : une heure de début et l'heure de fin arrondie (RG16).
 * Jamais de technicien ni de déplacement (RG15) : le technicien est recalculé
 * à la confirmation.
 */
export class HoraireResponseDto {
    @ApiProperty({ example: '2026-06-02T06:30:00.000Z' })
    debut!: string;

    @ApiProperty({
        example: '2026-06-02T07:30:00.000Z',
        description: 'Début + N créneaux de 30 min (durée arrondie)',
    })
    fin!: string;
}

/** Période cherchée, du lendemain au 30ᵉ jour, en jours de Paris (RG4). */
export class PeriodeHorairesResponseDto {
    @ApiProperty({ example: '2026-06-02' })
    debut!: string;

    @ApiProperty({ example: '2026-07-01' })
    fin!: string;
}

/**
 * Réponse de la demande des horaires. La période est renvoyée pour que le
 * calendrier borne sa navigation sans calculer de jour lui-même (même choix
 * que les écarts du 22/11 et du 23/11/2026). Liste vide : aucun créneau (RG18).
 */
export class HorairesDisponiblesResponseDto {
    @ApiProperty({ type: () => PeriodeHorairesResponseDto })
    periode!: PeriodeHorairesResponseDto;

    @ApiProperty({ type: () => [HoraireResponseDto] })
    horaires!: HoraireResponseDto[];
}
