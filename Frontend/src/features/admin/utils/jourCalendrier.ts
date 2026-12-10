// Dates du calendrier affiché. FullCalendar donne chaque case du mois comme
// une date à minuit, heure locale du navigateur : on en lit le jour avec les
// accesseurs locaux. Ce n'est pas un calcul de fuseau : la date du jour et le
// regroupement des créneaux par jour de Paris sont faits par l'API.

const deux = (n: number) => String(n).padStart(2, '0');

/** Case du calendrier → 'AAAA-MM-JJ', clé des jours renvoyés par l'API. */
export function jourDeCase(date: Date): string {
    return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

/** Premier jour du mois affiché → 'AAAA-MM'. */
export function moisDeCase(date: Date): string {
    return `${date.getFullYear()}-${deux(date.getMonth() + 1)}`;
}

/**
 * 'AAAA-MM-JJ' → 'Jeudi'. Pure arithmétique de calendrier : le jour est lu à
 * midi UTC et formaté en UTC, aucun fuseau n'intervient.
 */
export function nomDuJour(jour: string): string {
    const nom = new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', {
        weekday: 'long',
        timeZone: 'UTC',
    });
    return nom.charAt(0).toUpperCase() + nom.slice(1);
}

/** 'AAAA-MM-JJ' → 'JJ/MM/AAAA', pour l'affichage. */
export function formaterJour(jour: string): string {
    const [annee, mois, j] = jour.split('-');
    return `${j}/${mois}/${annee}`;
}

/** 'AAAA-MM-JJ' → 'JJ/MM', sans l'année (« couverte jusqu'au 10/11 »). */
export function formaterJourCourt(jour: string): string {
    const [, mois, j] = jour.split('-');
    return `${j}/${mois}`;
}

/**
 * Jour de Paris d'un instant renvoyé par l'API (ISO, en UTC), au format
 * 'AAAA-MM-JJ'. Affichage seulement : une intervention à 0h30 à Paris le 1er
 * du mois est encore le dernier jour du mois précédent en UTC.
 */
export function jourAParis(instant: string): string {
    return new Date(instant).toLocaleDateString('en-CA', {
        timeZone: 'Europe/Paris',
    });
}
