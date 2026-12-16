// Mise en forme d'une intervention du client, partagée par la carte et le
// dialogue de détail. Affichage seulement : les données (fin arrondie, prix
// figé, statut client) viennent de l'API.
//
// Fuseau explicite (Europe/Paris, le fuseau d'exploitation) : la date et
// l'heure affichées sont celles de l'intervention, même si l'appareil est
// réglé sur un autre fuseau. Référence : technicien/utils/formatInterventionTechnicien.
import type {
    InterventionClient,
    InterventionStatut,
} from '../types/clientIntervention.types';

const FUSEAU = 'Europe/Paris';

// « À reconfirmer » : libellé imposé par la spec (RG4), jamais « En conflit ».
// Court, pour tenir sur une ligne dans la pastille (CA14) ; le texte « Nous
// allons vous contacter » est affiché à part, sous l'horaire de la carte.
export const STATUT_LABELS: Record<InterventionStatut, string> = {
    Planifiee: 'Planifiée',
    Realisee: 'Réalisée',
    Annulee: 'Annulée',
    AReconfirmer: 'À reconfirmer',
};

// Formateurs créés une fois : Intl est coûteux à construire
const formatJourLong = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: FUSEAU,
});

const formatHeure = new Intl.DateTimeFormat('fr-FR', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23', // 0 à 23
    timeZone: FUSEAU,
});

/** « mardi 2 juin 2026 » */
export function formatDate(iso: string): string {
    return formatJourLong.format(new Date(iso));
}

/** « 8h30 » */
function heure(iso: string): string {
    // Les parties séparées plutôt que le texte formaté : selon le
    // navigateur, l'heure sort « 8 » ou « 08 » ; Number() garde « 8 »
    const parties = formatHeure.formatToParts(new Date(iso));
    const partie = (type: 'hour' | 'minute') =>
        parties.find((p) => p.type === type)?.value ?? '';
    return `${Number(partie('hour'))}h${partie('minute')}`;
}

/** « 8h30 – 9h30 » : du début à la fin arrondie (RG2) */
export function formatPlage(i: Pick<InterventionClient, 'debut' | 'fin'>) {
    return `${heure(i.debut)} – ${heure(i.fin)}`;
}

/** « 59,00 € » */
export function formatPrix(prix: number): string {
    return prix.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}

/** « 3 rue Garibaldi, 69003 Lyon » */
export function formatAdresse(a: InterventionClient['adresse']): string {
    return `${a.numero ? `${a.numero} ` : ''}${a.rue}, ${a.codePostal} ${a.ville}`;
}
