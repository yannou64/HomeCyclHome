import {
    ConflictException,
    ForbiddenException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { finArrondie } from '../../../shared/domain/blocs';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { refusDebutDeclaration } from './get-saisie-declaration.use-case';
import type { InterventionTechnicienDetailResponseDto } from '../dto/output/technicien-intervention-detail-response.dto';

/**
 * Fiche d'une intervention pour son technicien (US-02 « Ouvrir la fiche de mon
 * intervention 2.0 »). Le rôle est contrôlé par le guard (RG1, CA13) ; ce use
 * case contrôle, dans cet ordre :
 *  1. l'existence : 404 (RG3, CA01) ;
 *  2. le propriétaire : 403 (RG3, CA01). Avant le statut : on ne dit rien de
 *     l'intervention d'un collègue, pas même qu'elle n'est plus planifiée ;
 *  3. le statut : 409 avec un code (RG4, CA02, écart du 09/12/2026), que
 *     l'écran lit pour revenir à la liste.
 * Il ne modifie rien (RG13).
 */
@Injectable()
export class GetTechnicienInterventionDetailUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        interventionId: string,
        technicienId: string,
    ): Promise<InterventionTechnicienDetailResponseDto> {
        // Même lecture que la fiche de l'admin : une seule définition de ce
        // qu'est une fiche. On n'en renvoie que ce que le technicien voit.
        const f = await this.repo.findFicheIntervention(interventionId);
        if (!f) throw new NotFoundException('Intervention introuvable.');
        if (f.planning.technicien.id !== technicienId) {
            throw new ForbiddenException(
                "Vous n'avez pas accès à cette intervention.",
            );
        }
        if (f.statut !== 'Planifiee') {
            throw new ConflictException({
                message:
                    "Cette intervention n'est plus planifiée : l'administrateur l'a modifiée.",
                code: 'INTERVENTION_NON_PLANIFIEE',
            });
        }

        const debut = new Date(f.dateDebut);
        return {
            id: f.id,
            forfait: f.forfaitNom,
            zone: f.planning.zone
                ? {
                      nom: f.planning.zone.nom,
                      couleur: f.planning.zone.couleur,
                      isActive: f.planning.zone.isActive,
                  }
                : null,
            client: f.client,
            debut: f.dateDebut,
            fin: finArrondie(debut, f.dureeMinutes).toISOString(),
            adresse: f.planning.adresse,
            cycle: { type: f.cycle.type, marque: f.cycle.marque },
            prix: f.prixFige,
            commentaireClient: f.commentaireClient,
            photosClient: f.photosClient,
            commentairePartage: f.commentairePartage,
            // Sienne et Planifiée sont déjà garanties plus haut : reste
            // l'heure de début (RG2 de « Déclarer une intervention réalisée »)
            declarable: refusDebutDeclaration(debut, new Date()) === null,
        };
    }
}
