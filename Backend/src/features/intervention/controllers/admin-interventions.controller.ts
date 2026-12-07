import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GetAdminInterventionsUseCase } from '../use-cases/get-admin-interventions.use-case';
import { GetCompteursInterventionsUseCase } from '../use-cases/get-compteurs-interventions.use-case';
import { GetAdminInterventionDetailUseCase } from '../use-cases/get-admin-intervention-detail.use-case';
import { GetAdminInterventionsQueryDto } from '../dto/input/get-admin-interventions-query.dto';
import { PaginatedAdminInterventionsResponseDto } from '../dto/output/paginated-admin-interventions-response.dto';
import { CompteursInterventionsResponseDto } from '../dto/output/compteurs-interventions-response.dto';

// Supervision des interventions (cas d'utilisation « (Admin) Superviser les
// interventions 2.0 ») : session ET rôle admin, toutes les interventions sans
// restriction de propriété (RG1).
@ApiTags('Administration — Interventions')
@ApiCookieAuth('access_token')
@Controller('admin/interventions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminInterventionsController {
    constructor(
        private readonly getAllUseCase: GetAdminInterventionsUseCase,
        private readonly getCompteursUseCase: GetCompteursInterventionsUseCase,
        private readonly getDetailUseCase: GetAdminInterventionDetailUseCase,
    ) {}

    @ApiOkResponse({
        description: "Une page d'un onglet, 20 interventions par page",
        type: PaginatedAdminInterventionsResponseDto,
    })
    @Get()
    getAll(@Query() query: GetAdminInterventionsQueryDto) {
        return this.getAllUseCase.execute(query);
    }

    // Déclarée AVANT ':id' : sinon Nest lirait « compteurs » comme un id
    @ApiOkResponse({
        description: 'Compteurs de Conflits, Planifiés et À clôturer',
        type: CompteursInterventionsResponseDto,
    })
    @Get('compteurs')
    getCompteurs() {
        return this.getCompteursUseCase.execute();
    }

    @ApiOkResponse({ description: "Détail d'une intervention" })
    @Get(':id')
    getDetail(@Param('id') id: string) {
        return this.getDetailUseCase.execute(id);
    }
}
