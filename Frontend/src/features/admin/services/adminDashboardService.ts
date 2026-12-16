import { apiClient } from '../../../shared/services/apiClient';
import type { ActiviteMois, AdminStats } from '../types/dashboard.types';

export const adminDashboardService = {
    async getStats(): Promise<AdminStats> {
        const r = await apiClient.get<AdminStats>('/admin/stats');
        return r.data;
    },

    // Activité et chiffre d'affaires du mois en cours (US-03)
    async getActivite(): Promise<ActiviteMois> {
        const r = await apiClient.get<ActiviteMois>('/admin/stats/activite');
        return r.data;
    },
};
