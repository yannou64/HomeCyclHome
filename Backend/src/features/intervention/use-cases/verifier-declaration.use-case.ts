import { Inject, Injectable } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { controlerDeclaration } from './get-saisie-declaration.use-case';

/**
 * Vérification de la saisie du paiement, avant la confirmation (US-01
 * « Saisir le paiement de l'intervention 2.0 », séquence, étapes 13 à 16).
 *
 * La forme de la saisie (montant obligatoire, positif ou nul, au centime ;
 * mode de l'énumération) est déjà contrôlée par le DTO, avant d'arriver ici
 * (CA11 à CA14). Restent les contrôles d'accès, refaits parce que l'état a
 * pu changer depuis l'ouverture de l'écran. N'écrit rien : la déclaration
 * se fait après la confirmation (US-02).
 */
@Injectable()
export class VerifierDeclarationUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(interventionId: string, technicienId: string): Promise<void> {
        controlerDeclaration(
            await this.repo.trouverEtatDeclaration(interventionId),
            technicienId,
            new Date(),
        );
    }
}
