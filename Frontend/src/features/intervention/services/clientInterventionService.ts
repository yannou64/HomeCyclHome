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

    // Envoi groupé : FormData est détecté par Axios (multipart/form-data)
    async addPhotos(
        id: string,
        photos: File[],
    ): Promise<{ count: number; urls: string[] }> {
        const form = new FormData();
        photos.forEach((f) => form.append('photos', f));
        const r = await apiClient.post<{ count: number; urls: string[] }>(
            `/interventions/${id}/photos`,
            form,
        );
        return r.data;
    },

    async cancelIntervention(id: string): Promise<void> {
        await apiClient.patch(`/interventions/${id}/annuler`);
    },
};
