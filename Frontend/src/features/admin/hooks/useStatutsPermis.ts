import { useCallback } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { adminInterventionsService } from '../services/adminInterventionsService';
import type { StatutsPermis } from '../types/adminIntervention.types';

/**
 * Statuts proposés par « Modifier le statut » (US-01 « Choisir une
 * transition permise 2.0 »). Appelé par le contenu du dialogue, monté à
 * chaque ouverture : les statuts sont relus à chaque fois, jamais gardés
 * d'une ouverture à l'autre (le statut a pu changer entre-temps).
 */
export function useStatutsPermis(interventionId: string) {
    // Loader stable : ne change que si l'intervention change
    const charger = useCallback(
        () => adminInterventionsService.getStatutsPermis(interventionId),
        [interventionId],
    );
    const { data, isLoading, error } = useAsyncData<StatutsPermis | null>(
        charger,
        null,
        'Impossible de charger les statuts possibles.',
    );
    return { statutsPermis: data, isLoading, error };
}
