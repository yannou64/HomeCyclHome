import { Controller, Get, UseGuards } from '@nestjs/common';
import {
    ApiCookieAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GetAdminStatsUseCase } from '../use-cases/get-admin-stats.use-case';
import { GetActiviteMoisUseCase } from '../use-cases/get-activite-mois.use-case';
import { AdminStatsResponseDto } from '../dto/output/admin-stats-response.dto';
import { ActiviteMoisResponseDto } from '../dto/output/activite-mois-response.dto';

@ApiTags('Administration — Tableau de bord')
@ApiCookieAuth('access_token')
@Controller('admin/stats')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminStatsController {
    constructor(
        private readonly getStatsUseCase: GetAdminStatsUseCase,
        private readonly getActiviteMoisUseCase: GetActiviteMoisUseCase,
    ) {}

    @ApiOperation({
        summary:
            "Tableau de bord administrateur — alertes (conflits, couverture qui s'épuise, à clôturer) et chiffres clés, recalculés à chaque appel",
    })
    @ApiOkResponse({
        description: 'Alertes et chiffres clés du tableau de bord',
        type: AdminStatsResponseDto,
    })
    @Get()
    get(): Promise<AdminStatsResponseDto> {
        return this.getStatsUseCase.execute();
    }

    @ApiOperation({
        summary:
            "Activité et chiffre d'affaires du mois en cours — compteurs, chiffre d'affaires réel et prévisionnel, histogramme par jour, recalculés à chaque appel",
    })
    @ApiOkResponse({
        description: "Activité et chiffre d'affaires du mois en cours",
        type: ActiviteMoisResponseDto,
    })
    @Get('activite')
    getActivite(): Promise<ActiviteMoisResponseDto> {
        return this.getActiviteMoisUseCase.execute();
    }
}
