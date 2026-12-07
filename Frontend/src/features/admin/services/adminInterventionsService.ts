import { apiClient } from '../../../shared/services/apiClient';
import type {
    AdminInterventionDetail,
    CompteursInterventions,
    GetAdminInterventionsParams,
    PaginatedAdminInterventions,
} from '../types/adminIntervention.types';

export const adminInterventionsService = {
    // Une page d'un onglet (20 par page, fixé par l'API)
    async getInterventions(
        params: GetAdminInterventionsParams,
    ): Promise<PaginatedAdminInterventions> {
        const r = await apiClient.get<PaginatedAdminInterventions>(
            '/admin/interventions',
            { params },
        );
        return r.data;
    },

    // Compteurs des onglets Conflits, Planifiés et À clôturer
    async getCompteurs(): Promise<CompteursInterventions> {
        const r = await apiClient.get<CompteursInterventions>(
            '/admin/interventions/compteurs',
        );
        return r.data;
    },

    async getInterventionDetail(id: string): Promise<AdminInterventionDetail> {
        const r = await apiClient.get<AdminInterventionDetail>(
            `/admin/interventions/${id}`,
        );
        return r.data;
    },
};
