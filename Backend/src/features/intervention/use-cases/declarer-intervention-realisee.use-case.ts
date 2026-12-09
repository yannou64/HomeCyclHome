import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { controlerDeclaration } from './get-saisie-declaration.use-case';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import { aujourdHui, instantDuJour } from '../../../shared/domain/jour-travail';
import type { DeclarerInterventionRealiseeDto } from '../dto/input/declarer-intervention-realisee.dto';
import type { StatutModifieResponseDto } from '../dto/output/statut-modifie-response.dto';

/**
 * Texte de la trace de la déclaration (RG10, RG13) : « Intervention
 * déclarée réalisée. Montant encaissé : 72,50 € ; mode : Carte bancaire. »,
 * suivi du commentaire facultatif. L'horodatage et l'auteur « Technicien »
 * sont ajoutés par entreeCommentaire.
 *
 * Le montant s'écrit à la main (deux décimales, virgule) plutôt que par
 * toLocaleString : celui-ci sépare le symbole € par une espace insécable
 * étroite, qui dépend de la version d'ICU du serveur.
 */
export function texteDeclaration(
    montant: number,
    mode: string,
    commentaire?: string,
): string {
    const euros = montant.toFixed(2).replace('.', ',');
    const declaration = `Intervention déclarée réalisée. Montant encaissé : ${euros} € ; mode : ${mode}.`;
    return commentaire
        ? `${declaration} Commentaire : ${commentaire}`
        : declaration;
}

/**
 * Déclaration confirmée par le technicien (US-02 « Confirmer la déclaration
 * 2.0 »). Le serveur refait les contrôles de la saisie (US-01), puis écrit
 * statut, paiement et trace en une seule transaction conditionnelle.
 *
 * L'écriture réutilise celle de l'admin (`appliquerTransition`) : une seule
 * définition du passage Planifiée → Réalisée avec son paiement, tout ou
 * rien (RG11). Seuls changent l'auteur de la trace et la date
 * d'encaissement, automatique (RG6).
 */
@Injectable()
export class DeclarerInterventionRealiseeUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        interventionId: string,
        technicienId: string,
        dto: DeclarerInterventionRealiseeDto,
    ): Promise<StatutModifieResponseDto> {
        // Mêmes contrôles qu'à la saisie : sienne, Planifiée, début passé.
        // Un seul instant pour tout le use case : contrôle, date et trace.
        const maintenant = new Date();
        controlerDeclaration(
            await this.repo.trouverEtatDeclaration(interventionId),
            technicienId,
            maintenant,
        );

        // Le DTO a retiré les espaces : un commentaire d'espaces est absent
        const commentaire = dto.commentaire || undefined;

        const { ok } = await this.repo.appliquerTransition({
            interventionId,
            // RG11 : l'écriture ne s'applique que si elle est encore
            // Planifiée (et non clôturée, ce qu'une Planifiée n'est jamais)
            statutAttendu: 'Planifiee',
            // RG8 : Réalisée, sans date de clôture (rien ne la renseigne)
            nouveauStatut: 'Realisee',
            // Les créneaux ne bougent pas : rien à revérifier ni à libérer
            exigerCreneaux: false,
            libererBloc: false,
            // RG6, RG8 : le paiement du jour de Paris, enregistré à minuit
            // heure de Paris, dans la même transaction (CA04)
            paiement: {
                montant: dto.montant,
                mode: dto.mode,
                date: instantDuJour(aujourdHui(maintenant), 0),
            },
            // RG10, RG13 : la trace, concaténée en tête (CA05)
            entreeCommentaire: entreeCommentaire(
                maintenant,
                'Technicien',
                texteDeclaration(dto.montant, dto.mode, commentaire),
            ),
        });

        // RG11, CA06 : mise en conflit entre la lecture et l'écriture. Même
        // code que la fiche : l'écran revient à la liste avec le message.
        if (!ok) {
            throw new ConflictException({
                message:
                    "Cette intervention n'est plus planifiée : l'administrateur l'a modifiée.",
                code: 'INTERVENTION_NON_PLANIFIEE',
            });
        }
        return { statut: 'Realisee' };
    }
}
