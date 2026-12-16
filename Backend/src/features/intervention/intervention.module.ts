import { Module } from '@nestjs/common';
import { InterventionsController } from './controllers/interventions.controller';
import { AdminInterventionsController } from './controllers/admin-interventions.controller';
import { InterventionsPrismaRepository } from './repositories/interventions.prisma.repository';
import { GetClientInterventionsUseCase } from './use-cases/get-client-interventions.use-case';
import { GetAdminInterventionsUseCase } from './use-cases/get-admin-interventions.use-case';
import { AjouterCommentaireAdminUseCase } from './use-cases/ajouter-commentaire-admin.use-case';
import { GetCompteursInterventionsUseCase } from './use-cases/get-compteurs-interventions.use-case';
import { GetAdminInterventionDetailUseCase } from './use-cases/get-admin-intervention-detail.use-case';
import { UploadInterventionPhotosUseCase } from './use-cases/upload-intervention-photos.use-case';
import { GetHorairesDisponiblesUseCase } from './use-cases/get-horaires-disponibles.use-case';
import { HorairesController } from './controllers/horaires.controller';
import { GetLimiteInterventionsUseCase } from './use-cases/get-limite-interventions.use-case';
import { ConfirmerReservationUseCase } from './use-cases/confirmer-reservation.use-case';
import { GetClientInterventionDetailUseCase } from './use-cases/get-client-intervention-detail.use-case';
import { AnnulerInterventionUseCase } from './use-cases/annuler-intervention.use-case';
import { GetStatutsPermisUseCase } from './use-cases/get-statuts-permis.use-case';
import { ModifierStatutInterventionUseCase } from './use-cases/modifier-statut-intervention.use-case';
import { GetSaisiePaiementUseCase } from './use-cases/get-saisie-paiement.use-case';
import { TechnicienInterventionsController } from './controllers/technicien-interventions.controller';
import { GetTechnicienInterventionsUseCase } from './use-cases/get-technicien-interventions.use-case';
import { GetTechnicienInterventionDetailUseCase } from './use-cases/get-technicien-intervention-detail.use-case';
import { GetSaisieDeclarationUseCase } from './use-cases/get-saisie-declaration.use-case';
import { VerifierDeclarationUseCase } from './use-cases/verifier-declaration.use-case';
import { DeclarerInterventionRealiseeUseCase } from './use-cases/declarer-intervention-realisee.use-case';
import { MettreInterventionEnConflitUseCase } from './use-cases/mettre-intervention-en-conflit.use-case';
import { ControlerPaiementInterventionUseCase } from './use-cases/controler-paiement-intervention.use-case';
import { RouvrirInterventionUseCase } from './use-cases/rouvrir-intervention.use-case';
import { CloturerInterventionUseCase } from './use-cases/cloturer-intervention.use-case';
import { RechercherClientsCreationUseCase } from './use-cases/rechercher-clients-creation.use-case';
import { GetDonneesClientCreationUseCase } from './use-cases/get-donnees-client-creation.use-case';
import { GetPreremplissageCreationUseCase } from './use-cases/get-preremplissage-creation.use-case';
import { VerifierDemandeCreationUseCase } from './use-cases/verifier-demande-creation.use-case';
import { GetHorairesCreationUseCase } from './use-cases/get-horaires-creation.use-case';
import { CreerInterventionPourClientUseCase } from './use-cases/creer-intervention-pour-client.use-case';
import { StorageModule } from '../../shared/storage/storage.module';
import { EmailModule } from '../email/email.module';
import { INTERVENTIONS_REPO } from './repositories/interventions.repository.interface';

@Module({
    imports: [StorageModule, EmailModule],
    controllers: [
        InterventionsController,
        AdminInterventionsController,
        HorairesController,
        TechnicienInterventionsController,
    ],
    providers: [
        {
            provide: INTERVENTIONS_REPO,
            useClass: InterventionsPrismaRepository,
        },
        GetClientInterventionsUseCase,
        GetAdminInterventionsUseCase,
        GetCompteursInterventionsUseCase,
        GetAdminInterventionDetailUseCase,
        AjouterCommentaireAdminUseCase,
        UploadInterventionPhotosUseCase,
        GetHorairesDisponiblesUseCase,
        GetLimiteInterventionsUseCase,
        ConfirmerReservationUseCase,
        GetClientInterventionDetailUseCase,
        AnnulerInterventionUseCase,
        GetStatutsPermisUseCase,
        ModifierStatutInterventionUseCase,
        GetSaisiePaiementUseCase,
        GetTechnicienInterventionsUseCase,
        GetTechnicienInterventionDetailUseCase,
        GetSaisieDeclarationUseCase,
        VerifierDeclarationUseCase,
        DeclarerInterventionRealiseeUseCase,
        MettreInterventionEnConflitUseCase,
        ControlerPaiementInterventionUseCase,
        CloturerInterventionUseCase,
        RouvrirInterventionUseCase,
        RechercherClientsCreationUseCase,
        GetDonneesClientCreationUseCase,
        GetPreremplissageCreationUseCase,
        VerifierDemandeCreationUseCase,
        GetHorairesCreationUseCase,
        CreerInterventionPourClientUseCase,
    ],
    // Les compteurs des onglets et la lecture de l'activité du mois (même
    // condition que la liste « Toutes »), repris par le tableau de bord de
    // l'admin (« Consulter les alertes du tableau de bord 2.0 », RG10)
    exports: [GetCompteursInterventionsUseCase, INTERVENTIONS_REPO],
})
export class InterventionModule {}
