import { ApiProperty } from '@nestjs/swagger';

/** Ce que la libération a fait : de quoi rédiger le message de réussite. */
export class LiberationResponseDto {
    // Tous les créneaux de la plage, tous statuts (RG8)
    @ApiProperty()
    creneauxSupprimes!: number;

    // Interventions Planifiées passées en conflit (RG9)
    @ApiProperty()
    interventionsEnConflit!: number;
}
