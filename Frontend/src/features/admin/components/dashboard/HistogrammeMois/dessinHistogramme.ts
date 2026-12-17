import type { JourActivite } from '../../../types/dashboard.types';
import styles from './HistogrammeMois.module.scss';

/*
 * Le dessin de l'histogramme du mois, en fonctions pures : séries, repère,
 * échelle et tracé d'un bâton. Partagé par HistogrammeMois (axe, infobulle)
 * et BatonJour (un jour).
 */

// Les statuts empilés, de la base vers le haut, dans l'ordre de RG16. La
// couleur vient du SCSS (option C, validée par le skill dataviz).
export const SERIES = [
    { cle: 'planifiees', libelle: 'Planifiées', classe: styles.planifiee },
    { cle: 'enConflit', libelle: 'En conflit', classe: styles.enConflit },
    { cle: 'realisees', libelle: 'Réalisées', classe: styles.realisee },
] as const;

// Repère du dessin (unités du viewBox) : le SVG s'étire à la largeur de sa
// card, en gardant ses proportions. La marge du haut accueille le libellé
// « Aujourd'hui » (RepereAujourdhui)
export const LARGEUR = 720;
export const HAUTEUR = 254;
export const MARGE = { haut: 26, droite: 8, bas: 28, gauche: 32 };
export const ZONE_L = LARGEUR - MARGE.gauche - MARGE.droite;
export const ZONE_H = HAUTEUR - MARGE.haut - MARGE.bas;
export const ECART = 2; // espace de la couleur du fond entre deux segments
export const ARRONDI = 4; // haut arrondi du bâton, base carrée

// Jours écrits sous l'axe, en plus du dernier : tous les écrire serait
// illisible
export const JOURS_ETIQUETES = new Set([1, 5, 10, 15, 20, 25]);

export const totalDuJour = (j: JourActivite) =>
    j.planifiees + j.enConflit + j.realisees;

// Pas possibles entre deux graduations : des nombres ronds
const PAS_ROND = [1, 2, 5, 10, 20, 50, 100];
// Sommet minimal de l'axe : un mois calme garde une échelle lisible, au lieu
// d'un bâton unique qui touche le haut (choix de Yannick du 16/12/2026)
const SOMMET_MIN = 5;

/**
 * Échelle verticale en nombres entiers : de 0 à 5 au moins, et au-delà
 * jusqu'au maximum du mois arrondi au pas, en cinq graduations au plus
 * (pas de 1, 2, 5, 10…). Exemples : maximum 3 → 0 à 5 de 1 en 1 ;
 * maximum 7 → 0 à 8 de 2 en 2 ; maximum 13 → 0 à 15 de 5 en 5. `y`
 * convertit un nombre d'interventions en ordonnée du viewBox.
 */
export function echelle(jours: JourActivite[]) {
    const max = Math.max(0, ...jours.map(totalDuJour));
    const pas =
        PAS_ROND.find((p) => max <= SOMMET_MIN * p) ??
        Math.ceil(max / SOMMET_MIN);
    const sommet = Math.max(SOMMET_MIN, Math.ceil(max / pas) * pas);
    const graduations = Array.from(
        { length: sommet / pas + 1 },
        (_, i) => i * pas,
    );
    const y = (valeur: number) =>
        MARGE.haut + ZONE_H - (valeur / sommet) * ZONE_H;
    return { graduations, y };
}

/** Un segment d'un bâton : un statut du jour, déjà placé dans le repère. */
export type Segment = {
    cle: (typeof SERIES)[number]['cle'];
    classe: string;
    y: number; // haut du segment
    h: number; // hauteur
    r: number; // rayon de l'arrondi
    arrondi: boolean; // le plus haut du bâton : haut arrondi
};

/**
 * Les segments empilés d'un jour, de la base vers le haut (RG16). Un statut
 * à zéro n'a pas de segment ; le plus haut porte l'arrondi. Un espace de
 * ECART sépare chaque segment de celui du dessous.
 */
export function segmentsDuJour(
    jour: JourActivite,
    y: (valeur: number) => number,
    largeurBaton: number,
): Segment[] {
    const presents = SERIES.filter((s) => jour[s.cle] > 0);
    let cumul = 0; // interventions déjà empilées sous le segment courant
    return presents.map((s, i) => {
        const bas = y(cumul);
        const sommet = y(cumul + jour[s.cle]);
        // Au moins 1 unité de hauteur, pour rester visible
        const h = Math.max(1, bas - sommet - (cumul > 0 ? ECART : 0));
        cumul += jour[s.cle];
        return {
            cle: s.cle,
            classe: s.classe,
            y: sommet,
            h,
            r: Math.min(ARRONDI, h / 2, largeurBaton / 2),
            arrondi: i === presents.length - 1,
        };
    });
}

/** Rectangle au haut arrondi (rayon r), à la base carrée. */
export function cheminArrondiHaut(
    x: number,
    y: number,
    l: number,
    h: number,
    r: number,
): string {
    return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + l - r} Q${x + l},${y} ${x + l},${y + r} V${y + h} Z`;
}

/** « mardi 2 décembre », à partir d'un jour 'AAAA-MM-JJ' (calendrier pur). */
export function jourEnClair(jour: string): string {
    // Midi UTC, lu en UTC : le jour ne peut pas glisser d'un fuseau à l'autre
    return new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
    });
}
