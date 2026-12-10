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
import { AdminStatsResponseDto } from '../dto/output/admin-stats-response.dto';

@ApiTags('Administration — Tableau de bord')
@ApiCookieAuth('access_token')
@Controller('admin/stats')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminStatsController {
    constructor(private readonly getStatsUseCase: GetAdminStatsUseCase) {}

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
}
