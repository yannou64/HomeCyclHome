import { ApiProperty } from '@nestjs/swagger';
import { ClientCreationResponseDto } from './client-creation-response.dto';

/** Une adresse du client (lien PeutSeSituer encore valide). */
export class AdresseClientCreationResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ nullable: true, type: String })
    titre!: string | null; // libellé choisi par le client (« Maison »…)

    @ApiProperty({ nullable: true, type: String })
    numero!: string | null;

    @ApiProperty()
    rue!: string;

    @ApiProperty()
    codePostal!: string;

    @ApiProperty()
    ville!: string;
}

/** Un cycle du client. */
export class CycleClientCreationResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    libelle!: string;

    @ApiProperty()
    marque!: string;

    @ApiProperty()
    type!: string;
}

/**
 * Le client choisi, ses adresses et ses cycles (RG4) : seules valeurs que le
 * formulaire peut proposer. Listes vides = message bloquant à l'écran.
 */
export class DonneesClientCreationResponseDto {
    @ApiProperty({ type: ClientCreationResponseDto })
    client!: ClientCreationResponseDto;

    @ApiProperty({ type: [AdresseClientCreationResponseDto] })
    adresses!: AdresseClientCreationResponseDto[];

    @ApiProperty({ type: [CycleClientCreationResponseDto] })
    cycles!: CycleClientCreationResponseDto[];
}
