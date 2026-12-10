import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/**
 * Demande de création d'une intervention par l'admin, sans l'horaire : le
 * client, son adresse, son cycle et le forfait. Tous obligatoires : sans
 * l'un d'eux, l'admin ne passe pas à l'horaire (CA15). La confirmation
 * reprendra ces champs.
 */
export class VerifierDemandeCreationDto {
    @ApiProperty()
    @IsUUID('4', { message: 'Le client est invalide.' })
    clientId!: string;

    @ApiProperty()
    @IsUUID('4', { message: 'Choisissez une adresse.' })
    adresseId!: string;

    @ApiProperty()
    @IsUUID('4', { message: 'Choisissez un cycle.' })
    cycleId!: string;

    @ApiProperty()
    @IsUUID('4', { message: 'Choisissez un forfait.' })
    forfaitId!: string;
}
