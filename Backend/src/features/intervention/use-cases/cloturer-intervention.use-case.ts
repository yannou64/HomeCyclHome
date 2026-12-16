import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import { aujourdHui, instantDuJour } from '../../../shared/domain/jour-travail';
import { ecartDeMontant } from './get-admin-intervention-detail.use-case';
import type { CloturerInterventionDto } from '../dto/input/cloturer-intervention.dto';

/**
 * Bouton « Clôturer » de la fiche d'une intervention (« (Admin) Contrôler
 * le paiement et clôturer une intervention 2.0 », US-02).
 *
 * Un geste distinct de la correction du paiement depuis l'écart E1 du
 * 15/12/2026 : la correction s'enregistre d'abord
 * (ControlerPaiementInterventionUseCase), puis la clôture lit le montant
 * enregistré et calcule l'écart dessus (RG8). Elle pose la date de clôture
 * et sa trace en une transaction conditionnelle (RG13).
 */
@Injectable()
export class CloturerInterventionUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(id: string, dto: CloturerInterventionDto): Promise<void> {
        const etat = await this.repo.trouverEtatControle(id);
        if (!etat) throw new NotFoundException('Intervention introuvable');

        // RG3 : seule une Réalisée se clôture. Elle a toujours un paiement
        // (RG5 de « Modifier le statut »), sur lequel l'écart se calcule.
        // Une intervention déjà clôturée n'est pas refusée ici : l'écriture
        // conditionnelle s'en charge (RG13).
        if (etat.statut !== 'Realisee' || !etat.paiement) {
            throw new ConflictException({
                message: 'Seule une intervention réalisée peut être clôturée.',
                code: 'CLOTURE_IMPOSSIBLE',
            });
        }

        // RG8 : l'écart se calcule sur le montant enregistré, correction
        // comprise ; s'il y en a un, il doit être justifié. Un texte fait
        // d'espaces est vide. RG12 : la justification tient dans la même
        // entrée que la clôture.
        const montantLu = etat.paiement.montant;
        let trace = 'Clôture';
        if (ecartDeMontant(montantLu, etat.prixFige)) {
            const justification = dto.justification?.trim();
            if (!justification) {
                throw new BadRequestException({
                    message:
                        'Le montant encaissé diffère du prix : justifiez l’écart pour clôturer.',
                    code: 'JUSTIFICATION_OBLIGATOIRE',
                });
            }
            trace += ` · Justification de l’écart : ${justification}`;
        }

        // RG7, RG13 : une transaction, conditionnée à l'état et au montant lus
        const maintenant = new Date();
        const { ok } = await this.repo.cloturer({
            interventionId: id,
            montantLu,
            // RG7 : le jour de Paris, à minuit, comme la date d'encaissement
            cloture: instantDuJour(aujourdHui(maintenant), 0),
            entreeCommentaire: entreeCommentaire(maintenant, 'Admin', trace),
        });
        // CA17 : l'intervention a changé entre la lecture et l'écriture
        if (!ok) {
            throw new ConflictException({
                message:
                    'Cette intervention vient d’être modifiée : rechargez la fiche.',
                code: 'INTERVENTION_MODIFIEE',
            });
        }
    }
}
