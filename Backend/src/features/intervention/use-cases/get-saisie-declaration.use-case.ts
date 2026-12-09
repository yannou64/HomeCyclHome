import {
    ConflictException,
    ForbiddenException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type EtatDeclaration,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import {
    refusTransition,
    type RefusTransition,
} from '../../../shared/domain/transitions-intervention';
import { MODES_PAIEMENT } from '../../../shared/domain/paiement';
import type { SaisieDeclarationResponseDto } from '../dto/output/saisie-declaration-response.dto';

/**
 * RG2 : refus d'une déclaration dont l'heure de début n'est pas passée, ou
 * null. Pas de seconde définition de « début passé » : c'est le refus de
 * Planifiée vers Réalisée du tableau des transitions (même message, même
 * code DEBUT_NON_PASSE, début ≤ maintenant selon l'écart du 08/12/2026).
 * Pour une Planifiée, le tableau ne refuse Réalisée que pour l'heure : les
 * créneaux et la clôture ne concernent pas ce statut, d'où les deux valeurs
 * neutres ci-dessous.
 */
export function refusDebutDeclaration(
    datePrevue: Date,
    maintenant: Date,
): RefusTransition | null {
    return refusTransition(
        {
            statut: 'Planifiee',
            aDesCreneaux: true,
            cloturee: false,
            datePrevue,
        },
        'Realisee',
        maintenant,
    );
}

/**
 * Contrôles d'une action du technicien sur son intervention, communs à la
 * déclaration et à l'annulation ou au signalement (le serveur ne fait pas
 * confiance à l'écran). Le rôle est contrôlé par le guard ; ici, dans cet
 * ordre :
 *  1. l'existence : 404 ;
 *  2. le propriétaire : 403 (RG1 des deux cas d'utilisation). Avant le
 *     statut : on ne dit rien de l'intervention d'un collègue ;
 *  3. le statut Planifiée : 409 INTERVENTION_NON_PLANIFIEE (RG1), le code
 *     que l'écran lit déjà pour revenir à la liste.
 * Renvoie l'état lu, garanti non nul, pour la suite du use case.
 */
export function controlerInterventionDuTechnicien(
    etat: EtatDeclaration | null,
    technicienId: string,
): EtatDeclaration {
    if (!etat) throw new NotFoundException('Intervention introuvable.');
    if (etat.technicienId !== technicienId) {
        throw new ForbiddenException(
            "Vous n'avez pas accès à cette intervention.",
        );
    }
    if (etat.statut !== 'Planifiee') {
        throw new ConflictException({
            message:
                "Cette intervention n'est plus planifiée : l'administrateur l'a modifiée.",
            code: 'INTERVENTION_NON_PLANIFIEE',
        });
    }
    return etat;
}

/**
 * Contrôles d'une déclaration par le technicien, communs à la saisie, à la
 * vérification et à la déclaration : ceux de toute action du technicien
 * (CA01, CA02), puis l'heure de début, propre à la déclaration :
 * 409 DEBUT_NON_PASSE (RG2, CA04). L'annulation et le signalement, eux,
 * sont possibles à tout moment.
 */
export function controlerDeclaration(
    etatLu: EtatDeclaration | null,
    technicienId: string,
    maintenant: Date,
): EtatDeclaration {
    const etat = controlerInterventionDuTechnicien(etatLu, technicienId);
    const refus = refusDebutDeclaration(etat.datePrevue, maintenant);
    if (refus) throw new ConflictException(refus);
    return etat;
}

/**
 * Données de l'écran « Déclarer le paiement » (US-01 « Saisir le paiement
 * de l'intervention 2.0 », séquence, étapes 3 à 8) : le prix figé et les
 * modes de paiement, après les contrôles d'accès. Ne modifie rien.
 */
@Injectable()
export class GetSaisieDeclarationUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        interventionId: string,
        technicienId: string,
    ): Promise<SaisieDeclarationResponseDto> {
        const etat = controlerDeclaration(
            await this.repo.trouverEtatDeclaration(interventionId),
            technicienId,
            new Date(),
        );
        return {
            // RG3 : affiché en lecture seule, et repris par l'écran pour
            // préremplir le montant encaissé
            prix: etat.prixFige,
            // RG3 : l'énumération fixe (copie : le tableau partagé reste intact)
            modesPaiement: [...MODES_PAIEMENT],
        };
    }
}
