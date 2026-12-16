import {
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
    type PaiementAEcrire,
} from '../repositories/interventions.repository.interface';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import { jourTravail } from '../../../shared/domain/jour-travail';
import { dateEncaissementValide } from './modifier-statut-intervention.use-case';
import type { ControlerPaiementInterventionDto } from '../dto/input/controler-paiement-intervention.dto';
import type { ControlePaiementResponseDto } from '../dto/output/controle-paiement-response.dto';

/**
 * « Enregistrer » du dialogue « Contrôler le paiement » de la fiche d'une
 * intervention (« (Admin) Contrôler le paiement et clôturer une
 * intervention 2.0 », US-01).
 *
 * L'admin corrige le paiement d'une Réalisée non clôturée. Le serveur relit
 * l'état, refuse ce qui n'est pas corrigeable, compare champ par champ et,
 * s'il y a un changement, remplace le paiement et le trace en une
 * transaction conditionnelle. La clôture est un geste distinct depuis
 * l'écart E1 du 15/12/2026 (CloturerInterventionUseCase) : elle lit le
 * montant que cette correction a enregistré (RG8).
 */
@Injectable()
export class ControlerPaiementInterventionUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        id: string,
        dto: ControlerPaiementInterventionDto,
    ): Promise<ControlePaiementResponseDto> {
        const etat = await this.repo.trouverEtatControle(id);
        // US-01 CA02
        if (!etat) throw new NotFoundException('Intervention introuvable');

        // RG5, écart du 09/12/2026 : seule une Réalisée a un paiement
        // corrigeable ; une En conflit se corrige à son retour en Réalisée
        if (etat.statut !== 'Realisee') {
            throw new ConflictException({
                message:
                    'Le paiement ne se corrige que sur une intervention réalisée.',
                code: 'PAIEMENT_NON_MODIFIABLE',
            });
        }
        // RG5 : clôturée, le paiement est en lecture seule
        if (etat.cloturee) {
            throw new ConflictException({
                message:
                    'Cette intervention est clôturée : décochez la clôture pour corriger le paiement.',
                code: 'CLOTUREE',
            });
        }

        // RG4 : montant et mode contrôlés par le DTO ; la date ici, au jour
        // de Paris, avec la même règle que la déclaration par l'admin
        const maintenant = new Date();
        const paiement: PaiementAEcrire = {
            montant: dto.paiement.montant,
            mode: dto.paiement.mode,
            date: dateEncaissementValide(
                dto.paiement.dateEncaissement,
                maintenant,
            ),
        };

        // RG6 : « ancien → nouveau » pour chaque champ modifié ; aucun
        // changement, aucune écriture (écart du 09/12/2026 : pas un refus)
        const changements = changementsDuPaiement(etat.paiement, paiement);
        if (changements.length === 0) return { paiementCorrige: false };

        // RG6 : une seule entrée réunit tous les champs modifiés ; RG13 :
        // une transaction, conditionnée à l'état lu
        const { ok } = await this.repo.enregistrerControle({
            interventionId: id,
            paiementLu: etat.paiement,
            paiement,
            entreeCommentaire: entreeCommentaire(
                maintenant,
                'Admin',
                changements.join(' · '),
            ),
        });
        // US-01 CA17 : l'intervention a changé entre la lecture et l'écriture
        if (!ok) {
            throw new ConflictException({
                message:
                    'Cette intervention vient d’être modifiée : rechargez la fiche.',
                code: 'INTERVENTION_MODIFIEE',
            });
        }
        return { paiementCorrige: true };
    }
}

/**
 * Les champs qui changent, mis en forme pour la trace (RG6) :
 * « Montant : 40 € → 45 € », « Mode : Espèces → Chèque »,
 * « Date d’encaissement : 02/11/2026 → 03/11/2026 ». Vide si rien ne change.
 *
 * Montants comparés au centime, en entiers (59 et 59,00 sont égaux) ; dates
 * comparées au jour de Paris (le paiement lu est stocké en instant UTC).
 */
function changementsDuPaiement(
    lu: PaiementAEcrire | null,
    nouveau: PaiementAEcrire,
): string[] {
    const centimes = (euros: number) => Math.round(euros * 100);
    const changements: string[] = [];

    if (!lu || centimes(lu.montant) !== centimes(nouveau.montant)) {
        changements.push(
            `Montant : ${lu ? euros(lu.montant) : '—'} → ${euros(nouveau.montant)}`,
        );
    }
    if (!lu || lu.mode !== nouveau.mode) {
        changements.push(`Mode : ${lu?.mode ?? '—'} → ${nouveau.mode}`);
    }
    const jourLu = lu ? jourTravail(lu.date) : null;
    const jourNouveau = jourTravail(nouveau.date);
    if (jourLu !== jourNouveau) {
        changements.push(
            `Date d’encaissement : ${jourLu ? jourFr(jourLu) : '—'} → ${jourFr(jourNouveau)}`,
        );
    }
    return changements;
}

// 45 → « 45 € » ; 45.5 → « 45,50 € »
function euros(montant: number): string {
    return Number.isInteger(montant)
        ? `${montant} €`
        : `${montant.toFixed(2).replace('.', ',')} €`;
}

// « 2026-11-03 » → « 03/11/2026 »
function jourFr(jour: string): string {
    const [annee, mois, j] = jour.split('-');
    return `${j}/${mois}/${annee}`;
}
