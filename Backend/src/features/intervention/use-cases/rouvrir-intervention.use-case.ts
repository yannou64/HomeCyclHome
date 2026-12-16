import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';

/**
 * Le bouton « Dé-clôturer » d'une intervention (US-03 « Rouvrir une
 * intervention clôturée 2.0 »). La confirmation a eu lieu à l'écran (RG11) :
 * le serveur vide la date de clôture et trace la levée, en une transaction.
 *
 * Comme le veut la séquence, rien n'est lu avant d'écrire : l'écriture
 * conditionnelle (« encore Réalisée et clôturée ») suffit à refuser une
 * intervention non clôturée (CA10) ou déjà rouverte par un autre admin
 * (CA11). L'intervention revient d'elle-même dans « À clôturer » : c'est la
 * date vide qui l'y place.
 */
@Injectable()
export class RouvrirInterventionUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(id: string): Promise<void> {
        const { ok } = await this.repo.retirerCloture({
            interventionId: id,
            // RG12 : date, heure, « Admin » et l'action
            entreeCommentaire: entreeCommentaire(
                new Date(),
                'Admin',
                'Clôture retirée',
            ),
        });
        if (!ok) {
            throw new ConflictException({
                message:
                    'Cette intervention n’est pas, ou plus, clôturée : rechargez la fiche.',
                code: 'NON_CLOTUREE',
            });
        }
    }
}
