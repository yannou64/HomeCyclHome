import { ApiProperty } from '@nestjs/swagger';
import { InterventionListItemResponseDto } from './intervention-list-item-response.dto';

/** Une photo jointe par le client. */
export class PhotoClientResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    url!: string;
}

/**
 * Détail d'une intervention pour son client (US-01, CA11) : les informations
 * de la liste, plus ce que le client a lui-même joint. Le commentaire partagé
 * et les photos du technicien n'y figurent jamais (RG11).
 */
export class InterventionClientDetailResponseDto extends InterventionListItemResponseDto {
    @ApiProperty({
        nullable: true,
        type: String,
        description: 'Commentaire saisi par le client à la réservation',
    })
    commentaire!: string | null;

    @ApiProperty({ type: () => [PhotoClientResponseDto] })
    photos!: PhotoClientResponseDto[];

    @ApiProperty({
        description:
            'Vrai si le client peut l’annuler maintenant (RG5) : l’écran affiche alors le bouton',
    })
    annulable!: boolean;
}
