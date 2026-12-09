import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import {
    ApiCookieAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GetTechnicienInterventionsUseCase } from '../use-cases/get-technicien-interventions.use-case';
import { TechnicienInterventionsResponseDto } from '../dto/output/technicien-interventions-response.dto';

/**
 * Espace technicien (« (Technicien) Consulter mes interventions 2.0 »). RG1 :
 * une session ET le rôle technicien, sur tout le controller (401 sans
 * session, 403 pour un autre rôle). RG13 : aucune route d'écriture ici.
 */
@ApiTags('Espace technicien')
@ApiCookieAuth('access_token')
@Controller('technicien/interventions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('technicien')
export class TechnicienInterventionsController {
    constructor(
        private readonly getTechnicienInterventionsUseCase: GetTechnicienInterventionsUseCase,
    ) {}

    // US-01 : le technicien est celui de la session, jamais un paramètre
    @ApiOperation({
        summary:
            'Mes interventions planifiées, en trois sections : Non traitées, Aujourd’hui, À venir',
    })
    @ApiOkResponse({ type: TechnicienInterventionsResponseDto })
    @Get()
    getMesInterventions(
        @Req() req: Request,
    ): Promise<TechnicienInterventionsResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.getTechnicienInterventionsUseCase.execute(userId);
    }
}
