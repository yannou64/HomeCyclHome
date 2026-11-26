import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetHorairesQueryDto } from '../dto/input/get-horaires-query.dto';
import { HorairesDisponiblesResponseDto } from '../dto/output/horaires-disponibles-response.dto';
import { GetHorairesDisponiblesUseCase } from '../use-cases/get-horaires-disponibles.use-case';

/**
 * Horaires proposés par le tunnel de réservation. Route **publique** (RG1) :
 * aucun guard, le tunnel propose des rendez-vous avant toute connexion. Elle
 * reste soumise au rate limiting global.
 */
@ApiTags('Réservation')
@Controller('horaires')
export class HorairesController {
    constructor(
        private readonly getHorairesDisponibles: GetHorairesDisponiblesUseCase,
    ) {}

    @ApiOperation({
        summary:
            'Heures de début possibles pour un forfait dans une zone, du lendemain au 30ᵉ jour',
    })
    @ApiOkResponse({ type: HorairesDisponiblesResponseDto })
    @Get()
    getHoraires(
        @Query() query: GetHorairesQueryDto,
    ): Promise<HorairesDisponiblesResponseDto> {
        return this.getHorairesDisponibles.execute(query);
    }
}
