import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/**
 * Paramètres d'URL de la demande des horaires (US-02 « Calculer et proposer
 * les horaires disponibles 2.0 »). Aucune période : le serveur la fixe (RG4).
 * Le forfait est transmis par son id, pas par sa durée : le serveur relit sa
 * durée et vérifie qu'il est actif et tarifé (RG3).
 */
export class GetHorairesQueryDto {
    @ApiProperty({ description: 'Zone de l’adresse, acquise dans le tunnel' })
    @IsUUID('4', { message: 'La zone est invalide.' })
    zoneId!: string;

    @ApiProperty({ description: 'Forfait choisi dans le tunnel' })
    @IsUUID('4', { message: 'Le forfait est invalide.' })
    forfaitId!: string;
}
