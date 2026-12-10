import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MinLength } from 'class-validator';

/**
 * Recherche d'un client par l'admin (RG2). Les espaces de début et de fin
 * sont retirés avant la validation : « D » entouré d'espaces reste un seul
 * caractère, donc refusé. Le formulaire n'appelle pas la route sous deux
 * caractères ; le serveur le revérifie (CA07).
 */
export class RechercherClientsCreationQueryDto {
    @ApiProperty({
        example: 'dup',
        description: 'Nom, prénom, e-mail ou téléphone, 2 caractères minimum',
    })
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsString()
    @MinLength(2, {
        message: 'Saisissez au moins deux caractères pour rechercher.',
    })
    recherche!: string;
}
