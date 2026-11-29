// Mise en forme d'une intervention du client, partagée par la carte et le
// dialogue de détail. Affichage seulement : les données (fin arrondie, prix
// figé, statut client) viennent de l'API.
import type {
    InterventionClient,
    InterventionStatut,
} from '../types/clientIntervention.types';

// « À reconfirmer » : libellé imposé par la spec (RG4), jamais « En conflit »
export const STATUT_LABELS: Record<InterventionStatut, string> = {
    Planifiee: 'Planifiée',
    Realisee: 'Réalisée',
    Annulee: 'Annulée',
    AReconfirmer: 'À reconfirmer : nous allons vous contacter',
};

/** « mardi 2 juin 2026 » */
export function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

/** « 8h30 » */
function heure(iso: string): string {
    const d = new Date(iso);
    return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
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
