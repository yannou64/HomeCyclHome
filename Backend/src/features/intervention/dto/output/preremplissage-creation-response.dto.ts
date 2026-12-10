import { ApiProperty } from '@nestjs/swagger';
import { ClientCreationResponseDto } from './client-creation-response.dto';

/**
 * Valeurs du formulaire de création reprises d'une intervention en conflit
 * (RG3). Une valeur devenue invalide est `null` : le champ reste vide, à
 * ressaisir.
 */
export class PreremplissageCreationResponseDto {
    @ApiProperty({ description: 'Id de l’intervention en conflit reprise' })
    interventionId!: string;

    @ApiProperty({ type: ClientCreationResponseDto })
    client!: ClientCreationResponseDto; // jamais modifiable (RG3)

    @ApiProperty({ nullable: true, type: String })
    adresseId!: string | null;

    @ApiProperty({ nullable: true, type: String })
    cycleId!: string | null;

    @ApiProperty({ nullable: true, type: String })
    forfaitId!: string | null;

    @ApiProperty({ nullable: true, type: String })
    commentaireClient!: string | null;

    @ApiProperty({
        description:
            'Début de l’intervention en conflit (ISO 8601) : le calendrier s’y ouvre s’il est à venir (RG6)',
    })
    dateOrigine!: string;
}
