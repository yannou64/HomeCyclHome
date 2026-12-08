import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsDivisibleBy,
    IsInt,
    IsOptional,
    Matches,
    Max,
    Min,
} from 'class-validator';

// Un jour de Paris au format AAAA-MM-JJ (même format que la planification)
const FORMAT_JOUR = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// RG2, RG3 : heures en minutes d'horloge de Paris, de 7h00 (420) à 20h00
// (1200) bornes incluses (écart du 08/12/2026), au pas de 30 minutes
const HEURE_MIN = 7 * 60;
const HEURE_MAX = 20 * 60;
const PAS_MINUTES = 30;

/**
 * Saisie d'une libération (« Libérer le planning d'un technicien 2.0 ») : un
 * début (jour + heure), puis une fin (jour + heure) ou l'option « à partir
 * de ce moment ».
 *
 * Le DTO refuse ce qui est faux en soi : format du jour, heure hors de
 * 7h00–20h00 ou hors du pas de 30 minutes (CA07). Ce qui dépend de plusieurs
 * valeurs ou de l'heure courante (passé, ordre début/fin, fin absente, plage
 * vide) est contrôlé par le use case.
 *
 * Reçu par l'aperçu (US-01, US-02) et par la libération (US-02) : le verbe
 * est celui de la libération, l'opération principale.
 */
export class LibererPlanningDto {
    @ApiProperty({ example: '2026-12-08' })
    @Matches(FORMAT_JOUR, {
        message: 'La date de début est obligatoire, au format AAAA-MM-JJ.',
    })
    dateDebut!: string;

    @ApiProperty({ example: 840, description: 'Minutes d’horloge (14h00)' })
    @IsInt({ message: 'L’heure de début est un nombre entier de minutes.' })
    @Min(HEURE_MIN, { message: 'L’heure de début n’est pas avant 7h00.' })
    @Max(HEURE_MAX, { message: 'L’heure de début n’est pas après 20h00.' })
    @IsDivisibleBy(PAS_MINUTES, {
        message: 'L’heure de début suit le pas de 30 minutes.',
    })
    heureDebut!: number;

    // RG5 : « supprimer tous les créneaux à partir de ce moment ». Cochée, la
    // fin est ignorée, même si elle est transmise (CA13).
    @ApiPropertyOptional()
    @IsOptional()
    @IsBoolean({
        message: 'L’option « à partir de ce moment » est vraie ou fausse.',
    })
    aPartirDeCeMoment?: boolean;

    // Fin facultative pour le DTO : son absence n'est une erreur que si
    // l'option est décochée, ce que le use case contrôle (CA10)
    @ApiPropertyOptional({ example: '2026-12-08' })
    @IsOptional()
    @Matches(FORMAT_JOUR, {
        message: 'La date de fin est au format AAAA-MM-JJ.',
    })
    dateFin?: string;

    @ApiPropertyOptional({
        example: 960,
        description: 'Minutes d’horloge (16h00)',
    })
    @IsOptional()
    @IsInt({ message: 'L’heure de fin est un nombre entier de minutes.' })
    @Min(HEURE_MIN, { message: 'L’heure de fin n’est pas avant 7h00.' })
    @Max(HEURE_MAX, { message: 'L’heure de fin n’est pas après 20h00.' })
    @IsDivisibleBy(PAS_MINUTES, {
        message: 'L’heure de fin suit le pas de 30 minutes.',
    })
    heureFin?: number;

    // Libération seulement (l'aperçu l'ignore) : l'admin a confirmé
    // l'avertissement (RG7 : rien n'est appliqué sans confirmation)
    @ApiPropertyOptional()
    @IsOptional()
    @IsBoolean({ message: 'La confirmation est vraie ou fausse.' })
    confirmation?: boolean;
}
