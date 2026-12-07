/**
 * Un seul horaire par heure de début, porté par le technicien le moins chargé
 * — brique partagée, utilisée par la consultation des horaires et par le
 * recalcul du technicien à la confirmation. Règles : RG13 et RG14 de
 * « (Client) Réserver une intervention 2.0 ».
 *
 * Fonctions pures : aucun accès à la base, aucun import Nest ni Prisma.
 */
import type { BlocPossible, CreneauPlanifie } from './blocs';
import { jourTravail } from './jour-travail';

/**
 * Parmi des blocs possibles (sortis de `blocsPossibles`, donc triés par heure
 * de début), garde un seul bloc par heure de début : celui du technicien qui
 * porte le moins de créneaux d'intervention ce jour-là (RG13, RG14).
 *
 * À charge égale, le premier trouvé est retenu, sans autre critère : c'est le
 * premier bloc rencontré dans l'ordre reçu. `blocsPossibles` garde, pour une
 * même heure, l'ordre d'apparition des techniciens dans les créneaux ; le
 * repository les livre triés par heure puis par technicien, ce qui rend le
 * résultat reproductible.
 *
 * `creneaux` sert à compter la charge : ce sont les créneaux lus pour la
 * zone. Un technicien n'ayant qu'une zone par jour (contrainte de la
 * planification), ils contiennent toute sa journée.
 */
export function unHoraireParHeure(
    blocs: BlocPossible[],
    creneaux: CreneauPlanifie[],
): BlocPossible[] {
    const charges = chargesParTechnicienEtJour(creneaux);
    const chargeDe = (b: BlocPossible) =>
        charges.get(cle(b.technicienId, b.jour)) ?? 0;

    // Une entrée par heure de début (instant en millisecondes). Une Map garde
    // l'ordre d'insertion : le résultat reste trié comme les blocs reçus.
    const retenus = new Map<number, BlocPossible>();
    for (const bloc of blocs) {
        const heure = bloc.debut.getTime();
        const dejaRetenu = retenus.get(heure);
        // Strictement moins chargé seulement : à égalité, le premier reste
        if (!dejaRetenu || chargeDe(bloc) < chargeDe(dejaRetenu)) {
            retenus.set(heure, bloc);
        }
    }
    return [...retenus.values()];
}

/**
 * Charge d'un technicien pour une journée : le nombre de créneaux
 * d'intervention qu'il porte (statut Intervention réservée). Les déplacements
 * ne comptent pas (RG14).
 */
function chargesParTechnicienEtJour(
    creneaux: CreneauPlanifie[],
): Map<string, number> {
    const charges = new Map<string, number>();
    for (const c of creneaux) {
        if (c.statut !== 'InterventionReservee') continue;
        const k = cle(c.technicienId, jourTravail(c.dateDebut));
        charges.set(k, (charges.get(k) ?? 0) + 1);
    }
    return charges;
}

function cle(technicienId: string, jour: string): string {
    return `${technicienId}|${jour}`;
}
