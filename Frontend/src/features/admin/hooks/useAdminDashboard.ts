import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { adminDashboardService } from '../services/adminDashboardService';
import type { AdminStats } from '../types/dashboard.types';

// Loader défini hors du composant : référence stable, chargé à chaque montage
// de la section, donc à chaque retour sur le tableau de bord (RG11).
const loadStats = (): Promise<AdminStats | null> =>
    adminDashboardService.getStats();

export function useAdminDashboard() {
    const {
        data: stats,
        isLoading,
        error,
    } = useAsyncData(
        loadStats,
        null,
        'Impossible de charger le tableau de bord.',
    );

    return { stats, isLoading, error };
}
