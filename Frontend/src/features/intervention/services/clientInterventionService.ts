import { apiClient } from '../../../shared/services/apiClient';
import type {
    InterventionClient,
    InterventionDetail,
} from '../types/clientIntervention.types';

export const clientInterventionService = {
    // Triée par l'API : à venir d'abord, puis passées
    async getMyInterventions(): Promise<InterventionClient[]> {
        const r = await apiClient.get<InterventionClient[]>('/interventions');
        return r.data;
    },

    async getIntervention(id: string): Promise<InterventionDetail> {
        const r = await apiClient.get<InterventionDetail>(
            `/interventions/${id}`,
        );
        return r.data;
    },

    async cancelIntervention(id: string): Promise<void> {
        await apiClient.patch(`/interventions/${id}/annuler`);
    },
};
