import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

/**
 * Corps de l'ajout d'un commentaire par l'admin (RG14). Aucune longueur
 * maximale (décision du 07/12/2026). Les espaces de début et de fin sont
 * retirés avant la validation : un texte fait seulement d'espaces devient
 * vide, donc refusé (écart du 07/12/2026).
 */
export class AjouterCommentaireAdminDto {
    @ApiProperty({ example: 'Client rappelé, il préfère jeudi.' })
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsString()
    @IsNotEmpty({ message: 'Le commentaire ne peut pas être vide.' })
    texte!: string;
}
