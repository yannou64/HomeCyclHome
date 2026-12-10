// Fonctions pures du calendrier des horaires (US-03 « Choisir un horaire et
// voir la plage occupée 2.0 », repris par la création d'une intervention par
// l'admin). Aucune règle métier ici : la période, la fin
// arrondie et la liste des horaires viennent du serveur (US-02). On ne fait
// que de l'affichage : regrouper par jour, découper une plage en demi-heures,
// formater.
//
// Les jours se lisent dans le fuseau du navigateur, le même que celui de la
// grille FullCalendar (timeZone « local ») : un horaire tombe toujours dans
// la colonne du jour où il est dessiné. Jamais en UTC.
import type { Horaire } from '../types/horaire.types';

const DEMI_HEURE_MS = 30 * 60 * 1000;

/** Jour (AAAA-MM-JJ) d'un instant ISO, dans le fuseau du navigateur. */
export function jourDe(iso: string): string {
    const d = new Date(iso);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const j = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${j}`;
}

/**
 * Jour décalé de `n` jours (AAAA-MM-JJ). Calcul sur le calendrier, pas en
 * millisecondes : juste aux changements d'heure (journées de 23 h ou 25 h).
 */
export function decalerJour(jour: string, n: number): string {
    const [a, m, j] = jour.split('-').map(Number);
    const d = new Date(a, m - 1, j + n);
    return jourDe(d.toISOString());
}

/**
 * Jour d'ouverture du calendrier (CA03) : le premier jour qui a un horaire
 * (la liste est triée par le serveur), sinon le premier jour de la période.
 */
export function premierJourDisponible(
    horaires: Horaire[],
    debutPeriode: string,
): string {
    return horaires.length > 0 ? jourDe(horaires[0].debut) : debutPeriode;
}

/**
 * Les demi-heures occupées par un horaire, de son début à sa fin arrondie
 * exclue (CA06) : instants en millisecondes. 10h30 – 11h30 → 10h30, 11h00.
 */
export function demiHeuresDeLaPlage(horaire: Horaire): number[] {
    const debut = new Date(horaire.debut).getTime();
    const fin = new Date(horaire.fin).getTime();
    const demiHeures: number[] = [];
    for (let t = debut; t < fin; t += DEMI_HEURE_MS) demiHeures.push(t);
    return demiHeures;
}

/** Fin d'une demi-heure qui commence à `debutMs`, en ISO. */
export function finDeDemiHeure(debutMs: number): string {
    return new Date(debutMs + DEMI_HEURE_MS).toISOString();
}

/** « 8h30 », « 10h00 » : heure d'horloge du navigateur. */
function heure(iso: string): string {
    const d = new Date(iso);
    return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Récapitulatif d'un horaire (CA11) : « mar. 28 oct., 10h30 – 11h30 ». La
 * fin est la fin arrondie renvoyée par le serveur (RG16).
 */
export function formatRecapitulatif(horaire: Horaire): string {
    const date = new Date(horaire.debut).toLocaleDateString('fr-FR', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
    });
    return `${date}, ${heure(horaire.debut)} – ${heure(horaire.fin)}`;
}
