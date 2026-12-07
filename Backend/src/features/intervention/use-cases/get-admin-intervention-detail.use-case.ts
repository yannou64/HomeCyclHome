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
            ecartMontant: ecartDeMontant(fiche),
            actions: actionsPermises(fiche),
        };
    }
}

// RG5 : le montant encaissé diffère du prix figé. Aucun paiement déclaré :
// pas d'écart. Comparaison au centime, en entiers : 59 et 59,00 sont égaux,
// et les arrondis des nombres à virgule ne créent pas de faux écart.
function ecartDeMontant(fiche: FicheIntervention): boolean {
    if (!fiche.paiement) return false;
    const centimes = (euros: number) => Math.round(euros * 100);
    return (
        centimes(fiche.paiement.montantEncaisse) !== centimes(fiche.prixFige)
    );
}

// RG12 : les seules actions permises par le statut. L'ajout d'un commentaire
// n'en fait pas partie : il est toujours possible (RG14).
function actionsPermises(fiche: FicheIntervention): ActionFiche[] {
    switch (fiche.statut) {
        case 'Planifiee':
            return ['modifier-statut'];
        case 'EnConflit':
            return ['modifier-statut', 'creer-intervention'];
        case 'Realisee':
            // Clôturée : seulement décocher la clôture ; sinon clôturer
            return fiche.cloturee
                ? ['decocher-cloture']
                : ['cloturer', 'modifier-statut'];
        case 'Annulee':
            return []; // état final
    }
}
