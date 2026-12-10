import { useCallback } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { adminInterventionsService } from '../services/adminInterventionsService';
import type { PreremplissageCreation } from '../types/creationIntervention.types';

/**
 * Valeurs reprises d'une intervention en conflit (RG3), seulement si la
 * création part de sa fiche. Sans intervention d'origine : rien à charger.
 */
export function usePreremplissage(depuisId: string | null) {
    const charger = useCallback(
        () => adminInterventionsService.getPreremplissage(depuisId ?? ''),
        [depuisId],
    );
    const { data, isLoading, error } =
        useAsyncData<PreremplissageCreation | null>(
            charger,
            null,
            'Impossible de reprendre les valeurs de l’intervention en conflit.',
            { enabled: depuisId !== null },
        );
    return { preremplissage: data, isLoading, error };
}
