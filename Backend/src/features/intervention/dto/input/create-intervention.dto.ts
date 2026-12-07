import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsIn,
    IsISO8601,
    IsNumber,
    IsOptional,
    IsString,
    IsUUID,
    MaxLength,
    ValidateIf,
    ValidateNested,
} from 'class-validator';

/**
 * Adresse de l'intervention (RG21) : une adresse enregistrée du client
 * (`saved`), ou une adresse issue de l'autocomplétion (`autocomplete`), créée
 * ou retrouvée par son google_place_id. Les champs requis dépendent de la
 * source : `@ValidateIf` n'exige que ceux de la source choisie.
 */
export class AdresseReservationInputDto {
    @ApiProperty({ enum: ['saved', 'autocomplete'] })
    @IsIn(['saved', 'autocomplete'])
    source!: 'saved' | 'autocomplete';

    // --- source « saved » ---
    @ApiPropertyOptional({ description: 'Id de l’adresse (table Adresses)' })
    @ValidateIf((a: AdresseReservationInputDto) => a.source === 'saved')
    @IsUUID('4', { message: 'L’adresse est invalide.' })
    adresseId?: string;

    // --- source « autocomplete » ---
    @ApiPropertyOptional()
    @ValidateIf((a: AdresseReservationInputDto) => a.source === 'autocomplete')
    @IsString()
    rue?: string;

    @ApiPropertyOptional()
    @ValidateIf((a: AdresseReservationInputDto) => a.source === 'autocomplete')
    @IsString()
    codePostal?: string;

    @ApiPropertyOptional()
    @ValidateIf((a: AdresseReservationInputDto) => a.source === 'autocomplete')
    @IsString()
    ville?: string;

    @ApiPropertyOptional()
    @ValidateIf((a: AdresseReservationInputDto) => a.source === 'autocomplete')
    @IsNumber()
    latitude?: number;

    @ApiPropertyOptional()
    @ValidateIf((a: AdresseReservationInputDto) => a.source === 'autocomplete')
    @IsNumber()
    longitude?: number;

    @ApiPropertyOptional()
    @ValidateIf((a: AdresseReservationInputDto) => a.source === 'autocomplete')
    @IsString()
    googlePlaceId?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    numero?: string;
}

/**
 * Cycle de l'intervention (RG21) : un cycle du client (`existing`), ou un
 * cycle créé à la volée (`new`), marque et type requis (CA12).
 */
export class CycleReservationInputDto {
    @ApiProperty({ enum: ['existing', 'new'] })
    @IsIn(['existing', 'new'])
    source!: 'existing' | 'new';

    @ApiPropertyOptional()
    @ValidateIf((c: CycleReservationInputDto) => c.source === 'existing')
    @IsUUID('4', { message: 'Le cycle est invalide.' })
    cycleId?: string;

    @ApiPropertyOptional()
    @ValidateIf((c: CycleReservationInputDto) => c.source === 'new')
    @IsUUID('4', { message: 'La marque est requise.' })
    marqueId?: string;

    @ApiPropertyOptional()
    @ValidateIf((c: CycleReservationInputDto) => c.source === 'new')
    @IsUUID('4', { message: 'Le type de cycle est requis.' })
    typeCycleId?: string;
}

/**
 * Corps de la confirmation (US-04 « Confirmer la réservation 2.0 »). L'horaire
 * est transmis par son seul début : le serveur rejoue le calcul, retrouve le
 * bloc et attribue le technicien lui-même (RG22). Aucune zone : elle est
 * déduite de l'adresse (RG2). Les photos suivent par la route existante
 * (écart du 26/11/2026).
 */
export class CreateInterventionDto {
    @ApiProperty({ type: () => AdresseReservationInputDto })
    @ValidateNested()
    @Type(() => AdresseReservationInputDto)
    adresse!: AdresseReservationInputDto;

    @ApiProperty({ type: () => CycleReservationInputDto })
    @ValidateNested()
    @Type(() => CycleReservationInputDto)
    cycle!: CycleReservationInputDto;

    @ApiProperty()
    @IsUUID('4', { message: 'Le forfait est invalide.' })
    forfaitId!: string;

    @ApiProperty({ example: '2026-06-02T06:30:00.000Z' })
    @IsISO8601({ strict: true }, { message: 'L’horaire est invalide.' })
    debut!: string;

    @ApiPropertyOptional({ description: 'Facultatif (RG21)' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    commentaire?: string;
}
