import {
    Body,
    Controller,
    Get,
    Param,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import {
    ApiCookieAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GetAdminInterventionsUseCase } from '../use-cases/get-admin-interventions.use-case';
import { GetCompteursInterventionsUseCase } from '../use-cases/get-compteurs-interventions.use-case';
import { GetAdminInterventionDetailUseCase } from '../use-cases/get-admin-intervention-detail.use-case';
import { AjouterCommentaireAdminUseCase } from '../use-cases/ajouter-commentaire-admin.use-case';
import { AjouterCommentaireAdminDto } from '../dto/input/ajouter-commentaire-admin.dto';
import { AdminInterventionDetailResponseDto } from '../dto/output/admin-intervention-detail-response.dto';
import { CommentairePartageResponseDto } from '../dto/output/commentaire-partage-response.dto';
import { GetAdminInterventionsQueryDto } from '../dto/input/get-admin-interventions-query.dto';
import { PaginatedAdminInterventionsResponseDto } from '../dto/output/paginated-admin-interventions-response.dto';
import { CompteursInterventionsResponseDto } from '../dto/output/compteurs-interventions-response.dto';
import { GetStatutsPermisUseCase } from '../use-cases/get-statuts-permis.use-case';
import { StatutsPermisResponseDto } from '../dto/output/statuts-permis-response.dto';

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
        private readonly ajouterCommentaireUseCase: AjouterCommentaireAdminUseCase,
        private readonly getStatutsPermisUseCase: GetStatutsPermisUseCase,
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

    @ApiOkResponse({
        description: "Fiche d'une intervention et ses actions permises",
        type: AdminInterventionDetailResponseDto,
    })
    @Get(':id')
    getDetail(@Param('id') id: string) {
        return this.getDetailUseCase.execute(id);
    }

    // « (Admin) Modifier le statut d'une intervention 2.0 », US-01 : les
    // statuts proposés depuis le statut actuel, et leurs exigences
    @ApiOkResponse({
        description: 'Statuts permis depuis le statut actuel',
        type: StatutsPermisResponseDto,
    })
    @Get(':id/statuts-permis')
    getStatutsPermis(@Param('id') id: string) {
        return this.getStatutsPermisUseCase.execute(id);
    }

    // Ajout au commentaire partagé (RG14) : 201, le commentaire à jour
    @ApiCreatedResponse({
        description: 'Commentaire partagé à jour',
        type: CommentairePartageResponseDto,
    })
    @Post(':id/commentaires')
    ajouterCommentaire(
        @Param('id') id: string,
        @Body() dto: AjouterCommentaireAdminDto,
    ) {
        return this.ajouterCommentaireUseCase.execute(id, dto.texte);
    }
}
