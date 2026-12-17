import { Inject, Injectable } from '@nestjs/common';
import type { StatutIntervention } from '../../../generated/prisma/enums';
import type {
    ActiviteMoisJourResponseDto,
    ActiviteMoisResponseDto,
} from '../dto/output/activite-mois-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
    type LigneActivite,
} from '../../intervention/repositories/interventions.repository.interface';
import {
    ajouterJours,
    aujourdHui,
    jourTravail,
    type JourCalendaire,
} from '../../../shared/domain/jour-travail';

/**
 * RG13 : le mois d'un jour de Paris, du 1er au dernier jour. Calcul sur le
 * texte « AAAA-MM-JJ » et par ajouterJours (calendrier pur) : aucun fuseau
 * n'intervient, jamais un jour calculé en UTC.
 */
function moisDe(jour: JourCalendaire): {
    du: JourCalendaire;
    au: JourCalendaire;
} {
    const [annee, mois] = jour.split('-').map(Number);
    const du = `${jour.slice(0, 7)}-01`;
    // Le 1er du mois suivant, moins un jour : 28, 29, 30 ou 31 selon le mois
    const suivant =
        mois === 12
            ? `${annee + 1}-01-01`
            : `${annee}-${String(mois + 1).padStart(2, '0')}-01`;
    return { du, au: ajouterJours(suivant, -1) };
}

// Les statuts empilés dans l'histogramme (RG16) ; les Annulées n'y sont pas
const BATON: Partial<
    Record<StatutIntervention, keyof Omit<ActiviteMoisJourResponseDto, 'jour'>>
> = {
    Planifiee: 'planifiees',
    EnConflit: 'enConflit',
    Realisee: 'realisees',
};

// Les sommes se font en centimes entiers : additionner des euros à virgule
// en nombres flottants peut donner 74,99999… au lieu de 75
const enCentimes = (euros: number) => Math.round(euros * 100);

/**
 * Compteurs, chiffre d'affaires et histogramme des interventions d'un mois
 * (RG14 à RG16). `lignes` : les interventions du mois, déjà filtrées par la
 * base sur leur date prévue.
 */
function activiteDuMois(
    lignes: LigneActivite[],
    mois: { du: JourCalendaire; au: JourCalendaire },
): Omit<ActiviteMoisResponseDto, 'mois' | 'aujourdhui'> {
    const avec = (statut: StatutIntervention) =>
        lignes.filter((l) => l.statut === statut);

    // RG15 : réel = encaissé des Réalisées, clôturées ou non ; prévisionnel =
    // réel + prix figés des Planifiées. En conflit et Annulées : rien, même
    // une Annulée qui garde son paiement (CA07).
    const reel = avec('Realisee').reduce(
        (somme, l) => somme + enCentimes(l.montantEncaisse ?? 0),
        0,
    );
    const planifie = avec('Planifiee').reduce(
        (somme, l) => somme + enCentimes(l.prixFige),
        0,
    );

    // RG16 : un bâton par jour du mois, y compris les jours sans
    // intervention (à zéro). La Map garde l'ordre d'insertion : du 1er au
    // dernier jour.
    const parJour = new Map<JourCalendaire, ActiviteMoisJourResponseDto>();
    for (let j = mois.du; j <= mois.au; j = ajouterJours(j, 1)) {
        parJour.set(j, { jour: j, planifiees: 0, enConflit: 0, realisees: 0 });
    }
    for (const l of lignes) {
        const baton = BATON[l.statut];
        // Le jour se lit dans le fuseau d'exploitation : le 01/12 à 00h30 à
        // Paris compte le 01/12, pas le 30/11 (CA10)
        const jour = parJour.get(jourTravail(l.datePrevue));
        if (baton && jour) jour[baton] += 1;
    }

    return {
        // RG14 : Total compte tout, En conflit comprises ; les trois autres
        // ne font pas la somme du total
        activite: {
            total: lignes.length,
            planifiees: avec('Planifiee').length,
            cloturees: avec('Realisee').filter((l) => l.cloturee).length,
            annulees: avec('Annulee').length,
        },
        chiffreAffaires: {
            reel: reel / 100,
            previsionnel: (reel + planifie) / 100,
        },
        histogramme: [...parJour.values()],
    };
}

/**
 * Activité et chiffre d'affaires du mois en cours (US-03 « Afficher
 * l'activité et le chiffre d'affaires du mois 2.0 »), recalculés à chaque
 * appel (RG11).
 *
 * Les interventions sont lues avec la condition de la liste « Toutes »
 * filtrée sur le mois (RG10) : une card et la liste qu'elle ouvre donnent le
 * même nombre. Le chiffre d'affaires n'a pas de page source : il est calculé
 * ici, et nulle part ailleurs.
 */
@Injectable()
export class GetActiviteMoisUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly interventions: Pick<
            IInterventionsRepository,
            'trouverActivite'
        >,
    ) {}

    async execute(): Promise<ActiviteMoisResponseDto> {
        // RG13 : le mois d'aujourd'hui, en jours de Paris. Ce jour est aussi
        // renvoyé : l'écran y pose le repère « Aujourd'hui » (RG16), sans
        // recalculer le fuseau de son côté
        const aujourdhui = aujourdHui();
        const mois = moisDe(aujourdhui);
        const lignes = await this.interventions.trouverActivite(
            mois.du,
            mois.au,
        );
        return { mois, aujourdhui, ...activiteDuMois(lignes, mois) };
    }
}
