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
import {
    exigencesTransition,
    refusTransition,
    texteTransition,
} from '../../../shared/domain/transitions-intervention';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import { aujourdHui, instantDuJour } from '../../../shared/domain/jour-travail';
import type { PaiementAEcrire } from '../repositories/interventions.repository.interface';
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

        // RG5 : Réalisée exige un paiement complet
        const paiement =
            vers === 'Realisee' ? paiementValide(dto, maintenant) : undefined;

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
            bloc: vers === 'Annulee' ? 'libere' : 'conserve',
            // RG5 : écrit, ou remplacé, dans la même transaction (US-02 CA14)
            paiement,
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

/**
 * RG5 : le paiement d'un passage en Réalisée. Montant et mode ont déjà été
 * contrôlés par le DTO (forme, montant ≥ 0, mode connu) ; restent la
 * présence du paiement et sa date d'encaissement.
 */
function paiementValide(
    dto: ModifierStatutInterventionDto,
    maintenant: Date,
): PaiementAEcrire {
    const p = dto.paiement;
    if (!p) {
        throw new BadRequestException({
            message:
                'Le montant encaissé et le mode de paiement sont obligatoires.',
            code: 'PAIEMENT_OBLIGATOIRE',
        });
    }
    return {
        montant: p.montant,
        mode: p.mode,
        date: dateEncaissementValide(p.dateEncaissement, maintenant),
    };
}

/**
 * La date d'encaissement d'un paiement saisi par l'admin : obligatoire et
 * jamais future. Partagée par le passage en Réalisée (RG5 de « Modifier le
 * statut ») et la correction du paiement (RG4 de « Contrôler le paiement et
 * clôturer », « les mêmes validations qu'à la déclaration »).
 *
 * Les jours se comparent à Paris, jamais en UTC : à 0h30 à Paris, la date du
 * jour est acceptée même si l'UTC dit encore la veille. Renvoie l'instant à
 * enregistrer : le jour saisi, à minuit heure de Paris.
 */
export function dateEncaissementValide(
    jour: string | undefined,
    maintenant: Date,
): Date {
    // Deux jours AAAA-MM-JJ se comparent comme des textes
    if (!jour || jour > aujourdHui(maintenant)) {
        throw new BadRequestException({
            message:
                "La date d'encaissement est obligatoire et ne peut pas être future.",
            code: 'DATE_ENCAISSEMENT',
        });
    }
    return instantDuJour(jour, 0);
}
