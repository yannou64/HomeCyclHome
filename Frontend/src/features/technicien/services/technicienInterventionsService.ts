import { apiClient } from '../../../shared/services/apiClient';
import type {
    FicheInterventionTechnicien,
    MesInterventionsTechnicien,
} from '../types/technicienIntervention.types';

export const technicienInterventionsService = {
    /** Mes interventions planifiées, déjà classées en trois sections. */
    async getMesInterventions(): Promise<MesInterventionsTechnicien> {
        const r = await apiClient.get<MesInterventionsTechnicien>(
            '/technicien/interventions',
        );
        return r.data;
    },

    /** Fiche d'une de mes interventions (409 si elle n'est plus planifiée). */
    async getFiche(id: string): Promise<FicheInterventionTechnicien> {
        const r = await apiClient.get<FicheInterventionTechnicien>(
            `/technicien/interventions/${id}`,
        );
        return r.data;
    },
};
