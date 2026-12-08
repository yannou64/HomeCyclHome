import { ApiProperty } from '@nestjs/swagger';

/**
 * Ce que la libération supprimerait (RG7) : de quoi rédiger l'avertissement.
 * Renvoyé seulement pour une plage valide, qui contient au moins un créneau
 * (RG6).
 */
export class ApercuLiberationResponseDto {
    // Tous les créneaux du technicien dans la plage, tous statuts (RG8)
    @ApiProperty()
    creneauxSupprimes!: number;

    // Interventions distinctes dont un créneau de bloc est dans la plage
    // (RG9)
    @ApiProperty()
    interventionsTouchees!: number;
}
