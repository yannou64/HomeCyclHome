import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { adminDashboardService } from '../services/adminDashboardService';
import type { ActiviteMois } from '../types/dashboard.types';

// Loader défini hors du composant : référence stable, chargé à chaque montage
// de la section, donc à chaque retour sur le tableau de bord (RG11)
const loadActivite = (): Promise<ActiviteMois | null> =>
    adminDashboardService.getActivite();

/**
 * Activité et chiffre d'affaires du mois en cours (US-03 « Afficher
 * l'activité et le chiffre d'affaires du mois 2.0 »). Un appel distinct des
 * alertes, comme dans la séquence de l'US : l'un peut échouer sans l'autre.
 */
export function useActiviteMois() {
    const {
        data: activite,
        isLoading,
        error,
    } = useAsyncData(
        loadActivite,
        null,
        "Impossible de charger l'activité du mois.",
    );

    return { activite, isLoading, error };
}
