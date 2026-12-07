import type { InterventionStatut } from '../types/adminIntervention.types';

// Statut tel qu'il s'affiche : les quatre statuts, plus « Réalisée ·
// clôturée », qui n'est pas un statut (RG6) mais une Réalisée dont la date
// de clôture est renseignée. Sert aussi de suffixe de classe CSS du badge.
export type StatutAffiche = InterventionStatut | 'RealiseeCloturee';

const LIBELLES: Record<StatutAffiche, string> = {
    EnConflit: 'En conflit',
    Planifiee: 'Planifiée',
    Realisee: 'Réalisée',
    RealiseeCloturee: 'Réalisée · clôturée',
    Annulee: 'Annulée',
};

/** Statut affiché d'une intervention, d'après ce que renvoie l'API. */
export function statutAffiche(intervention: {
    statut: InterventionStatut;
    cloturee?: boolean;
}): StatutAffiche {
    return intervention.statut === 'Realisee' && intervention.cloturee
        ? 'RealiseeCloturee'
        : intervention.statut;
}

export function libelleStatut(statut: StatutAffiche): string {
    return LIBELLES[statut];
}

// Valeurs proposées par le filtre de statut de « Toutes » : les quatre
// statuts, sans « clôturée » (écart du 07/12/2026)
export const STATUTS_FILTRABLES: InterventionStatut[] = [
    'EnConflit',
    'Planifiee',
    'Realisee',
    'Annulee',
];
