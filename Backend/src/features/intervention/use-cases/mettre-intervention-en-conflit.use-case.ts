import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { controlerInterventionDuTechnicien } from './get-saisie-declaration.use-case';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import type {
    ActionTechnicien,
    MettreInterventionEnConflitDto,
} from '../dto/input/mettre-intervention-en-conflit.dto';
import type { StatutModifieResponseDto } from '../dto/output/statut-modifie-response.dto';

/**
 * Texte de la trace (RG10) : l'action, puis le motif. L'horodatage et
 * l'auteur « Technicien » sont ajoutés par entreeCommentaire, ce qui donne
 * « 09/12/2026 14:05 — Technicien : Problème signalé. Motif : … ».
 */
const TEXTE_ACTION: Record<ActionTechnicien, string> = {
    annulation: 'Intervention annulée par le technicien.',
    signalement: 'Problème signalé.',
};

export function texteMiseEnConflit(
    action: ActionTechnicien,
    motif: string,
): string {
    return `${TEXTE_ACTION[action]} Motif : ${motif}`;
}

/**
 * Annulation ou signalement d'une intervention par son technicien
 * (« (Technicien) Annuler une intervention ou signaler un problème 2.0 »).
 * Le technicien ne tranche jamais : dans les deux cas, l'intervention passe
 * En conflit et l'admin décide de la suite (RG7).
 *
 * US-01 « Expliquer l'annulation ou le problème 2.0 » : les contrôles
 * (séquence, étapes 9 à 12). Le motif est déjà validé par le DTO (RG3).
 * US-02 « Mettre l'intervention en conflit 2.0 » : l'écriture, qui
 * réutilise la transaction des transitions de l'admin
 * (`appliquerTransition`) : une seule définition du passage Planifiée →
 * En conflit, conditionnel et tout ou rien (RG12).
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
        dto: MettreInterventionEnConflitDto,
    ): Promise<StatutModifieResponseDto> {
        // RG1 : existante (404), la sienne (403), encore Planifiée (409
        // INTERVENTION_NON_PLANIFIEE). Aucun contrôle de l'heure de début,
        // contrairement à la déclaration : l'action est possible à tout
        // moment, Non traitées comprises (RG2, CA03).
        controlerInterventionDuTechnicien(
            await this.repo.trouverEtatDeclaration(interventionId),
            technicienId,
        );

        const { ok } = await this.repo.appliquerTransition({
            interventionId,
            // RG12 : l'écriture ne s'applique que si elle est encore Planifiée
            statutAttendu: 'Planifiee',
            // RG7 : En conflit, jamais Annulée (seul l'admin annule)
            nouveauStatut: 'EnConflit',
            // Rien à revérifier : on quitte Planifiée, on n'y revient pas
            exigerCreneaux: false,
            // RG8 : annulation, le bloc est supprimé (sauf un déplacement
            // partagé) ; RG9 : signalement, les créneaux sont conservés
            bloc: dto.action === 'annulation' ? 'supprime' : 'conserve',
            // RG10 : la trace, concaténée en tête (CA06)
            entreeCommentaire: entreeCommentaire(
                new Date(),
                'Technicien',
                texteMiseEnConflit(dto.action, dto.motif),
            ),
        });

        // RG12, CA01 : déclarée ou mise en conflit entre la lecture et
        // l'écriture. Même code que la fiche : l'écran revient à la liste
        // avec le message.
        if (!ok) {
            throw new ConflictException({
                message:
                    "Cette intervention n'est plus planifiée : elle a été modifiée entre-temps.",
                code: 'INTERVENTION_NON_PLANIFIEE',
            });
        }
        return { statut: 'EnConflit' };
    }
}
