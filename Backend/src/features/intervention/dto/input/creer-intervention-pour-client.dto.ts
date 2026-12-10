import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsISO8601,
    IsOptional,
    IsString,
    IsUUID,
    MaxLength,
} from 'class-validator';
import { VerifierDemandeCreationDto } from './verifier-demande-creation.dto';

/**
 * Confirmation d'une intervention créée par l'admin pour un client (US-03
 * « Confirmer l'intervention pour le client 2.0 ») : la demande de l'US-01,
 * l'horaire choisi à l'US-02, le commentaire et, depuis un conflit,
 * l'intervention d'origine. Le technicien n'est jamais reçu : il est
 * recalculé (RG7).
 */
export class CreerInterventionPourClientDto extends VerifierDemandeCreationDto {
    @ApiProperty({
        example: '2026-06-02T06:30:00.000Z',
        description: 'Début de l’intervention choisi parmi les horaires',
    })
    @IsISO8601({ strict: true }, { message: 'L’horaire est invalide.' })
    debut!: string;

    @ApiPropertyOptional({
        description: 'Commentaire du client, prérempli depuis un conflit',
    })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    commentaire?: string;

    @ApiPropertyOptional({
        description: 'Intervention en conflit d’où part la création',
    })
    @IsOptional()
    @IsUUID('4', { message: 'L’intervention d’origine est invalide.' })
    interventionEnConflitId?: string;
}
