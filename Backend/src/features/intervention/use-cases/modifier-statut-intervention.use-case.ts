import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
    NotImplementedException,
} from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import {
    exigencesTransition,
    refusTransition,
    texteTransition,
} from '../../../shared/domain/transitions-intervention';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import type { ModifierStatutInterventionDto } from '../dto/input/modifier-statut-intervention.dto';
import type { StatutModifieResponseDto } from '../dto/output/statut-modifie-response.dto';

// RG11 : le refus d'un état changé entre-temps, avant ou pendant l'écriture
const STATUT_MODIFIE = {
    message: 'Ce statut vient d’être modifié',
    code: 'STATUT_MODIFIE',
} as const;

/**
 * Transition de statut demandée par l'admin (« (Admin) Modifier le statut
 * d'une intervention 2.0 »). Le serveur ne fait pas confiance à l'écran : il
 * relit l'état, refuse toute transition absente du tableau (US-01) ou
 * incomplète, puis l'applique en une transaction conditionnelle, tracée dans
 * le commentaire partagé (US-04).
 */
@Injectable()
export class ModifierStatutInterventionUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        id: string,
        dto: ModifierStatutInterventionDto,
    ): Promise<StatutModifieResponseDto> {
        const etat = await this.repo.trouverEtatTransition(id);
        if (!etat) throw new NotFoundException('Intervention introuvable');

        // US-04 CA01 : le statut a changé depuis l'ouverture de l'écran.
        // Contrôlé avant le tableau : l'admin a choisi depuis un autre
        // statut, son choix n'a plus de sens.
        if (etat.statut !== dto.statutAttendu) {
            throw new ConflictException(STATUT_MODIFIE);
        }

        // US-01 CA10 à CA13 : un refus porte un code, pour que l'écran
        // réagisse sans comparer de message (getApiErrorCode)
        const maintenant = new Date();
        const vers = dto.nouveauStatut;
        const refus = refusTransition(etat, vers, maintenant);
        if (refus) throw new ConflictException(refus);

        // RG7, RG9 : motif obligatoire pour certaines transitions. Le DTO a
        // retiré les espaces : un motif fait d'espaces est vide (écart E3).
        const motif = dto.motif?.trim() || undefined;
        if (exigencesTransition(etat.statut, vers).motifObligatoire && !motif) {
            throw new BadRequestException({
                message:
                    'Un motif est obligatoire pour ce changement de statut.',
                code: 'MOTIF_OBLIGATOIRE',
            });
        }

        // Provisoire, retiré avant la PR : Réalisée (paiement) arrive avec
        // l'US-02
        if (vers === 'Realisee') {
            throw new NotImplementedException(
                'Ce changement de statut sera bientôt disponible.',
            );
        }

        // RG10, RG11 : une transaction, conditionnée au statut vu par l'admin
        const { ok } = await this.repo.appliquerTransition({
            interventionId: id,
            statutAttendu: dto.statutAttendu,
            nouveauStatut: vers,
            // Écart E7 : sortir d'En conflit vers le planning exige des
            // créneaux, revérifiés sous verrou dans la transaction
            exigerCreneaux:
                etat.statut === 'EnConflit' &&
                (vers === 'Planifiee' || vers === 'Realisee'),
            // RG8 : l'annulation libère le bloc dans la même transaction
            libererBloc: vers === 'Annulee',
            entreeCommentaire: entreeCommentaire(
                maintenant,
                'Admin',
                texteTransition(etat.statut, vers, motif),
            ),
        });
        // L'état a changé entre la lecture et l'écriture (US-04 CA02)
        if (!ok) throw new ConflictException(STATUT_MODIFIE);

        return { statut: vers };
    }
}
