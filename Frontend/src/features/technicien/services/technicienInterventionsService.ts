import { apiClient } from '../../../shared/services/apiClient';
import type { MesInterventionsTechnicien } from '../types/technicienIntervention.types';

export const technicienInterventionsService = {
    /** Mes interventions planifiées, déjà classées en trois sections. */
    async getMesInterventions(): Promise<MesInterventionsTechnicien> {
        const r = await apiClient.get<MesInterventionsTechnicien>(
            '/technicien/interventions',
        );
        return r.data;
    },
};
