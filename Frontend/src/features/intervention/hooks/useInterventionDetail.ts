import { useCallback } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { clientInterventionService } from '../services/clientInterventionService';
import type { InterventionDetail } from '../types/clientIntervention.types';

/**
 * Détail d'une intervention du client : son commentaire et ses photos (US-01,
 * CA11). Chargé à l'ouverture du dialogue, rechargé si l'intervention change.
 */
export function useInterventionDetail(id: string) {
    const loadDetail = useCallback(
        () => clientInterventionService.getIntervention(id),
        [id],
    );
    const { data, isLoading, error, reload } =
        useAsyncData<InterventionDetail | null>(
            loadDetail,
            null,
            'Impossible de charger le détail de l’intervention.',
        );
    return { detail: data, isLoading, error, reload };
}
