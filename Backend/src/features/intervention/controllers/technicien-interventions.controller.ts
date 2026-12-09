import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
    Req,
    UseGuards,
} from '@nestjs/common';
import {
    ApiCookieAuth,
    ApiNoContentResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { GetTechnicienInterventionsUseCase } from '../use-cases/get-technicien-interventions.use-case';
import { MettreInterventionEnConflitUseCase } from '../use-cases/mettre-intervention-en-conflit.use-case';
import { MettreInterventionEnConflitDto } from '../dto/input/mettre-intervention-en-conflit.dto';
import { TechnicienInterventionsResponseDto } from '../dto/output/technicien-interventions-response.dto';
import { GetTechnicienInterventionDetailUseCase } from '../use-cases/get-technicien-intervention-detail.use-case';
import { InterventionTechnicienDetailResponseDto } from '../dto/output/technicien-intervention-detail-response.dto';
import { GetSaisieDeclarationUseCase } from '../use-cases/get-saisie-declaration.use-case';
import { VerifierDeclarationUseCase } from '../use-cases/verifier-declaration.use-case';
import { DeclarerInterventionRealiseeUseCase } from '../use-cases/declarer-intervention-realisee.use-case';
import { StatutModifieResponseDto } from '../dto/output/statut-modifie-response.dto';
import { SaisieDeclarationResponseDto } from '../dto/output/saisie-declaration-response.dto';
import { DeclarerInterventionRealiseeDto } from '../dto/input/declarer-intervention-realisee.dto';

/**
 * Espace technicien : « (Technicien) Consulter mes interventions 2.0 » (en
 * lecture seule, RG13) et « (Technicien) Déclarer une intervention réalisée
 * 2.0 ». Une session ET le rôle technicien, sur tout le controller (401 sans
 * session, 403 pour un autre rôle) ; le propriétaire est contrôlé par
 * chaque use case. Le technicien est toujours celui de la session, jamais
 * un paramètre.
 */
@ApiTags('Espace technicien')
@ApiCookieAuth('access_token')
@Controller('technicien/interventions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('technicien')
export class TechnicienInterventionsController {
    constructor(
        private readonly getTechnicienInterventionsUseCase: GetTechnicienInterventionsUseCase,
        private readonly getTechnicienInterventionDetailUseCase: GetTechnicienInterventionDetailUseCase,
        private readonly getSaisieDeclarationUseCase: GetSaisieDeclarationUseCase,
        private readonly verifierDeclarationUseCase: VerifierDeclarationUseCase,
        private readonly declarerInterventionRealiseeUseCase: DeclarerInterventionRealiseeUseCase,
        private readonly mettreInterventionEnConflitUseCase: MettreInterventionEnConflitUseCase,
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

    // US-02 : 404 inexistante, 403 d'un collègue, 409 si elle n'est plus
    // Planifiée (code INTERVENTION_NON_PLANIFIEE)
    @ApiOperation({ summary: 'Fiche d’une de mes interventions planifiées' })
    @ApiOkResponse({ type: InterventionTechnicienDetailResponseDto })
    @Get(':id')
    getFiche(
        @Req() req: Request,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    ): Promise<InterventionTechnicienDetailResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.getTechnicienInterventionDetailUseCase.execute(id, userId);
    }

    // Déclarer réalisée, US-01 : prix figé et modes de paiement. 404, 403
    // d'un collègue, 409 INTERVENTION_NON_PLANIFIEE ou DEBUT_NON_PASSE
    @ApiOperation({ summary: 'Données de la saisie du paiement' })
    @ApiOkResponse({ type: SaisieDeclarationResponseDto })
    @Get(':id/declaration')
    getSaisieDeclaration(
        @Req() req: Request,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    ): Promise<SaisieDeclarationResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.getSaisieDeclarationUseCase.execute(id, userId);
    }

    // Déclarer réalisée, US-01 : vérifie la saisie avant la confirmation,
    // sans rien écrire. 400 si le DTO refuse la saisie ; mêmes refus
    // d'accès que la route précédente ; 204 si tout est valide.
    @ApiOperation({ summary: 'Vérifier la saisie du paiement, sans écriture' })
    @ApiNoContentResponse()
    @Post(':id/declaration/verification')
    @HttpCode(204)
    verifierDeclaration(
        @Req() req: Request,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
        // Déclarer le corps suffit : c'est ce qui le fait valider par le
        // ValidationPipe global (CA11 à CA14). Le use case n'en a pas
        // besoin, la forme est tout ce qu'il y a à vérifier : le paramètre
        // reste inutilisé, d'où l'exception ESLint sur cette seule ligne.
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        @Body() _dto: DeclarerInterventionRealiseeDto,
    ): Promise<void> {
        const { userId } = req.user as { userId: string };
        return this.verifierDeclarationUseCase.execute(id, userId);
    }

    // Déclarer réalisée, US-02 : la saisie confirmée. Mêmes contrôles que
    // la vérification, puis statut, paiement et trace en une transaction.
    // 409 INTERVENTION_NON_PLANIFIEE si l'admin l'a modifiée entre-temps.
    // 200 et non 201 : une action sur une intervention existante.
    @ApiOperation({ summary: 'Déclarer une de mes interventions réalisée' })
    @ApiOkResponse({ type: StatutModifieResponseDto })
    @Post(':id/declaration')
    @HttpCode(200)
    declarer(
        @Req() req: Request,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
        @Body() dto: DeclarerInterventionRealiseeDto,
    ): Promise<StatutModifieResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.declarerInterventionRealiseeUseCase.execute(
            id,
            userId,
            dto,
        );
    }

    // Annuler ou signaler : une route pour les deux actions (séquence,
    // « Envoyer action et motif »). 400 si le motif est refusé par le DTO
    // (RG3), 403 d'un autre rôle (guard) ou d'un collègue, 409
    // INTERVENTION_NON_PLANIFIEE. 200 et non 201 : une action sur une
    // intervention existante.
    @ApiOperation({
        summary: 'Annuler une de mes interventions ou signaler un problème',
    })
    @ApiOkResponse({ type: StatutModifieResponseDto })
    @Post(':id/conflit')
    @HttpCode(200)
    mettreEnConflit(
        @Req() req: Request,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
        @Body() dto: MettreInterventionEnConflitDto,
    ): Promise<StatutModifieResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.mettreInterventionEnConflitUseCase.execute(id, userId, dto);
    }
}
