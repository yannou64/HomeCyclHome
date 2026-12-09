// Mise en forme des dates de l'espace technicien. Affichage seulement : la
// section d'une intervention est décidée par l'API.
//
// Fuseau explicite (Europe/Paris, le fuseau d'exploitation) : l'heure affichée
// est celle de l'intervention, même si le téléphone est réglé autrement.
const FUSEAU = 'Europe/Paris';

const formatJour = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: FUSEAU,
});

const formatHeure = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: FUSEAU,
});

/** « sam. 11 oct. » (wireframe de l'espace technicien) */
export function jourCourt(iso: string): string {
    return formatJour.format(new Date(iso));
}

/** « 09h00 » */
export function heureCourte(iso: string): string {
    // Intl donne « 09:00 » : on adopte la notation française du wireframe
    return formatHeure.format(new Date(iso)).replace(':', 'h');
}

const formatJourLong = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: FUSEAU,
});

/** « mardi 2 juin 2026 » (fiche) */
export function jourLong(iso: string): string {
    return formatJourLong.format(new Date(iso));
}

/** « 59,00 € » */
export function prixEnEuros(prix: number): string {
    return prix.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}
