import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { LibererPlanningDto } from '../dto/input/liberer-planning.dto';
import type { LiberationResponseDto } from '../dto/output/liberation-response.dto';
import {
    PLANNING_REPO,
    type IPlanningRepository,
} from '../repositories/planning.repository.interface';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import {
    compterPlageNonVide,
    verifierPlageLiberation,
} from './apercu-liberation.use-case';

// Texte de l'origine du conflit, imposé par RG12
const ORIGINE_CONFLIT = 'planning du technicien libéré par l’admin';

/**
 * Libère une plage du planning d'un technicien (US-02 « Libérer les créneaux
 * et traiter les interventions touchées 2.0 », séquence étapes 8 à 18).
 *
 * 1. Mêmes contrôles que l'aperçu (US-01), refaits au moment d'appliquer :
 *    l'heure a pu passer, la plage a pu se vider (écart du 08/12/2026).
 * 2. Sans confirmation, refus (409) avec les nombres de l'avertissement :
 *    rien n'est appliqué sans l'accord de l'admin (RG7, CA04).
 * 3. Le repository supprime, passe en conflit, trace et libère en une seule
 *    transaction (RG11).
 */
@Injectable()
export class LibererPlanningUseCase {
    constructor(
        @Inject(PLANNING_REPO) private readonly repo: IPlanningRepository,
    ) {}

    async execute(
        technicienId: string,
        saisie: LibererPlanningDto,
    ): Promise<LiberationResponseDto> {
        const plage = await verifierPlageLiberation(
            this.repo,
            technicienId,
            saisie,
        );
        // RG6 : une plage vide est refusée ici aussi
        const apercu = await compterPlageNonVide(
            this.repo,
            technicienId,
            plage,
        );

        // RG7 : garde côté serveur, même si la page a déjà averti l'admin
        if (!saisie.confirmation) {
            throw new ConflictException({
                message:
                    'La libération est irréversible : confirmez la suppression des créneaux.',
                ...apercu,
            });
        }

        const resultat = await this.repo.libererPlage({
            technicienId,
            debut: plage.debut,
            fin: plage.fin,
            // Horodatée maintenant, à l'heure de Paris (RG12)
            entreeConflit: entreeCommentaire(
                new Date(),
                'Système',
                ORIGINE_CONFLIT,
            ),
        });

        // Transaction annulée : un statut a changé pendant la libération
        if (!resultat) {
            throw new ConflictException(
                'Le planning du technicien a changé pendant la libération : rien n’a été modifié, réessayez.',
            );
        }
        return resultat;
    }
}
