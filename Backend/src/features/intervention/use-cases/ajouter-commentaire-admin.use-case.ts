import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import type { CommentairePartageResponseDto } from '../dto/output/commentaire-partage-response.dto';

/**
 * L'admin ajoute un commentaire depuis la fiche (RG14) : il est concaténé en
 * tête du commentaire partagé, précédé de la date, de l'heure et de « Admin ».
 * Permis quel que soit le statut, Annulée comprise.
 */
@Injectable()
export class AjouterCommentaireAdminUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        id: string,
        texte: string,
        maintenant: Date = new Date(),
    ): Promise<CommentairePartageResponseDto> {
        // Le DTO refuse déjà un texte vide ; la brique le refuse aussi, et
        // son erreur devient un 400 plutôt qu'un 500
        let entree: string;
        try {
            entree = entreeCommentaire(maintenant, 'Admin', texte);
        } catch {
            throw new BadRequestException(
                'Le commentaire ne peut pas être vide.',
            );
        }

        const commentaire = await this.repo.ajouterCommentaire(id, entree);
        if (commentaire === null) {
            throw new NotFoundException('Intervention introuvable'); // RG13
        }
        return { commentairePartage: commentaire };
    }
}
