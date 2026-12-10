import { ApiProperty } from '@nestjs/swagger';

/**
 * Un client tel que l'admin le retrouve pour lui créer une intervention
 * (« (Admin) Créer une intervention pour un client 2.0 », RG2) : de quoi le
 * reconnaître au téléphone, rien d'autre.
 */
export class ClientCreationResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;

    @ApiProperty()
    email!: string;

    @ApiProperty()
    telephone!: string;
}
