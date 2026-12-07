import { ApiProperty } from '@nestjs/swagger';

/**
 * Statut vu par le client (RG4 de « (Client) Suivre et annuler ses
 * interventions 2.0 ») : *En conflit* n'est jamais montré sous ce libellé
 * interne, il devient « À reconfirmer ».
 */
export type StatutClient =
    'Planifiee' | 'Realisee' | 'Annulee' | 'AReconfirmer';

export class AdresseInterventionResponseDto {
    @ApiProperty({ nullable: true, type: String })
    numero!: string | null;

    @ApiProperty()
    rue!: string;

    @ApiProperty()
    codePostal!: string;

    @ApiProperty()
    ville!: string;
}

/**
 * Une intervention dans « Mes interventions » (US-01). Jamais le commentaire
 * partagé (RG11), jamais le nom ni l'id du technicien (RG3).
 */
export class InterventionListItemResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ enum: ['Planifiee', 'Realisee', 'Annulee', 'AReconfirmer'] })
    statut!: StatutClient;

    @ApiProperty({ example: '2026-06-02T06:30:00.000Z' })
    debut!: string;

    @ApiProperty({
        example: '2026-06-02T07:30:00.000Z',
        description: 'Fin arrondie : début + N créneaux de 30 min',
    })
    fin!: string;

    @ApiProperty({ description: 'Nom du forfait' })
    forfait!: string;

    @ApiProperty({ description: 'Prix figé à la réservation', example: 59 })
    prix!: number;

    @ApiProperty({ description: 'Libellé que le client a donné au cycle' })
    cycle!: string;

    @ApiProperty({ type: () => AdresseInterventionResponseDto })
    adresse!: AdresseInterventionResponseDto;

    @ApiProperty({ description: 'Prénom seul du technicien (RG3)' })
    technicienPrenom!: string;
}
