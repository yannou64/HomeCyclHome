import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import {
    ApiCookieAuth,
    ApiCreatedResponse,
    ApiNoContentResponse,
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
import { ModifierStatutInterventionUseCase } from '../use-cases/modifier-statut-intervention.use-case';
import { ModifierStatutInterventionDto } from '../dto/input/modifier-statut-intervention.dto';
import { StatutModifieResponseDto } from '../dto/output/statut-modifie-response.dto';
import { GetSaisiePaiementUseCase } from '../use-cases/get-saisie-paiement.use-case';
import { ControlerPaiementInterventionUseCase } from '../use-cases/controler-paiement-intervention.use-case';
import { RouvrirInterventionUseCase } from '../use-cases/rouvrir-intervention.use-case';
import { CloturerInterventionUseCase } from '../use-cases/cloturer-intervention.use-case';
import { ControlerPaiementInterventionDto } from '../dto/input/controler-paiement-intervention.dto';
import { CloturerInterventionDto } from '../dto/input/cloturer-intervention.dto';
import { ControlePaiementResponseDto } from '../dto/output/controle-paiement-response.dto';
import { SaisiePaiementResponseDto } from '../dto/output/saisie-paiement-response.dto';
import { RechercherClientsCreationUseCase } from '../use-cases/rechercher-clients-creation.use-case';
import { GetDonneesClientCreationUseCase } from '../use-cases/get-donnees-client-creation.use-case';
import { GetPreremplissageCreationUseCase } from '../use-cases/get-preremplissage-creation.use-case';
import { VerifierDemandeCreationUseCase } from '../use-cases/verifier-demande-creation.use-case';
import { RechercherClientsCreationQueryDto } from '../dto/input/rechercher-clients-creation-query.dto';
import { VerifierDemandeCreationDto } from '../dto/input/verifier-demande-creation.dto';
import { ClientCreationResponseDto } from '../dto/output/client-creation-response.dto';
import { DonneesClientCreationResponseDto } from '../dto/output/donnees-client-creation-response.dto';
import { PreremplissageCreationResponseDto } from '../dto/output/preremplissage-creation-response.dto';
import { GetHorairesCreationUseCase } from '../use-cases/get-horaires-creation.use-case';
import { GetHorairesCreationQueryDto } from '../dto/input/get-horaires-creation-query.dto';
import { HorairesDisponiblesResponseDto } from '../dto/output/horaires-disponibles-response.dto';
import { CreerInterventionPourClientUseCase } from '../use-cases/creer-intervention-pour-client.use-case';
import { CreerInterventionPourClientDto } from '../dto/input/creer-intervention-pour-client.dto';
import { InterventionReserveeResponseDto } from '../dto/output/intervention-reservee-response.dto';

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
        private readonly modifierStatutUseCase: ModifierStatutInterventionUseCase,
        private readonly getSaisiePaiementUseCase: GetSaisiePaiementUseCase,
        private readonly controlerPaiementUseCase: ControlerPaiementInterventionUseCase,
        private readonly cloturerUseCase: CloturerInterventionUseCase,
        private readonly rouvrirUseCase: RouvrirInterventionUseCase,
        private readonly rechercherClientsUseCase: RechercherClientsCreationUseCase,
        private readonly getDonneesClientUseCase: GetDonneesClientCreationUseCase,
        private readonly getPreremplissageUseCase: GetPreremplissageCreationUseCase,
        private readonly verifierDemandeUseCase: VerifierDemandeCreationUseCase,
        private readonly getHorairesCreationUseCase: GetHorairesCreationUseCase,
        private readonly creerPourClientUseCase: CreerInterventionPourClientUseCase,
    ) {}

    @ApiOkResponse({
        description: "Une page d'un onglet, 20 interventions par page",
        type: PaginatedAdminInterventionsResponseDto,
    })
    @Get()
    getAll(@Query() query: GetAdminInterventionsQueryDto) {
        return this.getAllUseCase.execute(query);
    }

    // « (Admin) Créer une intervention pour un client 2.0 », US-01 : routes
    // de préparation, déclarées AVANT ':id' (« creation » n'est pas un id)
    @ApiOkResponse({
        description: 'Clients trouvés (10 au plus), liste vide si aucun',
        type: [ClientCreationResponseDto],
    })
    @Get('creation/clients')
    rechercherClients(@Query() query: RechercherClientsCreationQueryDto) {
        return this.rechercherClientsUseCase.execute(query.recherche);
    }

    @ApiOkResponse({
        description: 'Le client, ses adresses et ses cycles',
        type: DonneesClientCreationResponseDto,
    })
    @Get('creation/clients/:clientId')
    getDonneesClient(@Param('clientId') clientId: string) {
        return this.getDonneesClientUseCase.execute(clientId);
    }

    // 204 si la demande est valide ; 400 ou 404 avec le motif du refus
    @ApiNoContentResponse({ description: 'Demande valide' })
    @HttpCode(HttpStatus.NO_CONTENT)
    @Post('creation/verification')
    async verifierDemande(
        @Body() dto: VerifierDemandeCreationDto,
    ): Promise<void> {
        await this.verifierDemandeUseCase.execute(dto);
    }

    // US-02 : horaires d'aujourd'hui au 30ᵉ jour, sans technicien
    @ApiOkResponse({
        description: 'Période et heures de début possibles',
        type: HorairesDisponiblesResponseDto,
    })
    @Get('creation/horaires')
    getHorairesCreation(@Query() query: GetHorairesCreationQueryDto) {
        return this.getHorairesCreationUseCase.execute(query);
    }

    // US-03 : confirme l'intervention (201) ; 409 « Cet horaire n'est plus
    // disponible » (code HORAIRE_INDISPONIBLE) ou chevauchement
    @ApiCreatedResponse({
        description: 'Intervention créée, Planifiée',
        type: InterventionReserveeResponseDto,
    })
    @Post()
    creerPourClient(@Body() dto: CreerInterventionPourClientDto) {
        return this.creerPourClientUseCase.execute(dto);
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

    // Création pour un client, US-01 : le formulaire prérempli depuis une
    // intervention en conflit (409 si elle n'est pas en conflit)
    @ApiOkResponse({
        description: 'Valeurs préremplies, null si devenues invalides',
        type: PreremplissageCreationResponseDto,
    })
    @Get(':id/preremplissage')
    getPreremplissage(@Param('id') id: string) {
        return this.getPreremplissageUseCase.execute(id);
    }

    // US-02 : valeurs préremplies du paiement d'un passage en Réalisée
    @ApiOkResponse({
        description: 'Paiement prérempli et modes de paiement',
        type: SaisiePaiementResponseDto,
    })
    @Get(':id/saisie-paiement')
    getSaisiePaiement(@Param('id') id: string) {
        return this.getSaisiePaiementUseCase.execute(id);
    }

    // US-04 : applique une transition permise (200, le nouveau statut) ;
    // 409 si le statut a changé depuis l'ouverture de l'écran (RG11)
    @ApiOkResponse({
        description: 'Statut modifié',
        type: StatutModifieResponseDto,
    })
    @Patch(':id/statut')
    modifierStatut(
        @Param('id') id: string,
        @Body() dto: ModifierStatutInterventionDto,
    ) {
        return this.modifierStatutUseCase.execute(id, dto);
    }

    // « Contrôler le paiement et clôturer », US-01 : un « Enregistrer » du
    // dialogue « Contrôler le paiement » (200) ; 409 si l'intervention n'est
    // pas corrigeable ou a changé entre-temps (RG5, RG13)
    @ApiOkResponse({
        description: 'Paiement contrôlé',
        type: ControlePaiementResponseDto,
    })
    @Patch(':id/controle')
    controlerPaiement(
        @Param('id') id: string,
        @Body() dto: ControlerPaiementInterventionDto,
    ) {
        return this.controlerPaiementUseCase.execute(id, dto);
    }

    // « Contrôler le paiement et clôturer », US-02 : le bouton « Clôturer »
    // (204) ; 400 si un écart n'est pas justifié (RG8) ; 409 si
    // l'intervention n'est pas Réalisée ou a changé entre-temps (RG3, RG13)
    @ApiNoContentResponse({ description: 'Intervention clôturée' })
    @HttpCode(HttpStatus.NO_CONTENT)
    @Post(':id/cloture')
    async cloturer(
        @Param('id') id: string,
        @Body() dto: CloturerInterventionDto,
    ): Promise<void> {
        await this.cloturerUseCase.execute(id, dto);
    }

    // « Contrôler le paiement et clôturer », US-03 : le bouton
    // « Dé-clôturer » (204) ; 409 si l'intervention n'est pas, ou plus,
    // clôturée (RG11, RG13)
    @ApiNoContentResponse({ description: 'Clôture retirée' })
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete(':id/cloture')
    async rouvrir(@Param('id') id: string): Promise<void> {
        await this.rouvrirUseCase.execute(id);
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
