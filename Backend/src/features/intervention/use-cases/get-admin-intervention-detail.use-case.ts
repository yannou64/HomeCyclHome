import { NotFoundException, Injectable, Inject } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import type {
    ActionFiche,
    AdminInterventionDetailResponseDto,
    FicheIntervention,
} from '../dto/output/admin-intervention-detail-response.dto';
import { statutsPermis } from '../../../shared/domain/transitions-intervention';

/**
 * Fiche d'une intervention pour l'admin (US-02 « Consulter la fiche d'une
 * intervention 2.0 »). Le repository lit les quatre blocs ; le use case y
 * ajoute ce qui est une décision, pour que l'écran n'ait rien à calculer
 * (écart du 07/12/2026) : « plus de créneau », le marqueur d'écart et les
 * actions permises par le statut.
 */
@Injectable()
export class GetAdminInterventionDetailUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(id: string): Promise<AdminInterventionDetailResponseDto> {
        const fiche = await this.repo.findFicheIntervention(id);
        // RG13
        if (!fiche) throw new NotFoundException('Intervention introuvable');

        return {
            ...fiche,
            planning: {
                ...fiche.planning,
                // RG11 : une annulée, ou une intervention sans créneau (en
                // conflit dont les créneaux ont été supprimés)
                plusDeCreneau:
                    fiche.statut === 'Annulee' ||
                    fiche.planning.journee === null,
            },
            // RG5 : aucun paiement déclaré, pas d'écart
            ecartMontant: fiche.paiement
                ? ecartDeMontant(fiche.paiement.montantEncaisse, fiche.prixFige)
                : false,
            actions: actionsPermises(fiche),
        };
    }
}

/**
 * Le montant encaissé diffère du prix figé : RG5 de « Superviser » (le
 * marqueur de la fiche) et RG8 de « Contrôler le paiement et clôturer » (la
 * justification exigée à la clôture, calculée sur le montant corrigé).
 * Comparaison au centime, en entiers : 59 et 59,00 sont égaux, et les
 * arrondis des nombres à virgule ne créent pas de faux écart.
 */
export function ecartDeMontant(montant: number, prixFige: number): boolean {
    const centimes = (euros: number) => Math.round(euros * 100);
    return centimes(montant) !== centimes(prixFige);
}

// RG12 : les seules actions permises par le statut. L'ajout d'un commentaire
// n'en fait pas partie : il est toujours possible (RG14).
function actionsPermises(fiche: FicheIntervention): ActionFiche[] {
    // « Modifier le statut » : proposé dès qu'un statut est permis, selon le
    // tableau des transitions de « (Admin) Modifier le statut d'une
    // intervention 2.0 » (RG4, CA09 de l'US-01) — la même règle que l'écran
    // de modification et le serveur, jamais redéfinie ici
    const modifierStatut: ActionFiche[] =
        statutsPermis(
            {
                statut: fiche.statut,
                aDesCreneaux: fiche.planning.journee !== null,
                cloturee: fiche.cloturee,
                datePrevue: new Date(fiche.dateDebut),
            },
            new Date(),
        ).length > 0
            ? ['modifier-statut']
            : [];

    switch (fiche.statut) {
        case 'Planifiee':
            return modifierStatut;
        case 'EnConflit':
            return [...modifierStatut, 'creer-intervention'];
        case 'Realisee':
            // Clôturée : seulement décocher la clôture ; sinon clôturer
            return fiche.cloturee
                ? ['decocher-cloture']
                : ['cloturer', ...modifierStatut];
        case 'Annulee':
            return []; // état final
    }
}
