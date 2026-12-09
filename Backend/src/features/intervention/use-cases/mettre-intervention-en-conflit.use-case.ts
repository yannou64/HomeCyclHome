import { Inject, Injectable } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { controlerInterventionDuTechnicien } from './get-saisie-declaration.use-case';
import type { MettreInterventionEnConflitDto } from '../dto/input/mettre-intervention-en-conflit.dto';
import type { StatutModifieResponseDto } from '../dto/output/statut-modifie-response.dto';

/**
 * Annulation ou signalement d'une intervention par son technicien
 * (« (Technicien) Annuler une intervention ou signaler un problème 2.0 »).
 * Le technicien ne tranche jamais : dans les deux cas, l'intervention passe
 * En conflit et l'admin décide de la suite (RG7).
 *
 * US-01 « Expliquer l'annulation ou le problème 2.0 » : les contrôles
 * (séquence, étapes 9 à 12). Le motif est déjà validé par le DTO (RG3).
 * US-02 « Mettre l'intervention en conflit 2.0 » : l'écriture.
 */
@Injectable()
export class MettreInterventionEnConflitUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        interventionId: string,
        technicienId: string,
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- lu par l'écriture (US-02)
        _dto: MettreInterventionEnConflitDto,
    ): Promise<StatutModifieResponseDto> {
        // RG1 : existante (404), la sienne (403), encore Planifiée (409
        // INTERVENTION_NON_PLANIFIEE). Aucun contrôle de l'heure de début,
        // contrairement à la déclaration : l'action est possible à tout
        // moment, Non traitées comprises (RG2, CA03).
        controlerInterventionDuTechnicien(
            await this.repo.trouverEtatDeclaration(interventionId),
            technicienId,
        );

        // US-02 : écriture conditionnelle du passage en conflit, sort des
        // créneaux et trace du motif, en une transaction.
        return { statut: 'EnConflit' };
    }
}
