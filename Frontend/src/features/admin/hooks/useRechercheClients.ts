import { useCallback } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { adminInterventionsService } from '../services/adminInterventionsService';
import type { ClientCreation } from '../types/creationIntervention.types';

// RG2 : la recherche part à partir de deux caractères (CA07)
export const RECHERCHE_MIN = 2;

/**
 * Recherche d'un client pendant la saisie (US-01 « Préparer une intervention
 * pour un client 2.0 »). Sous deux caractères, aucun appel. Une réponse
 * arrivée après une saisie plus récente est ignorée par useAsyncData.
 */
export function useRechercheClients(saisie: string) {
    const recherche = saisie.trim();
    const active = recherche.length >= RECHERCHE_MIN;
    const charger = useCallback(
        () => adminInterventionsService.rechercherClients(recherche),
        [recherche],
    );
    const { data, isLoading, error } = useAsyncData<ClientCreation[]>(
        charger,
        [],
        'La recherche des clients a échoué.',
        { enabled: active },
    );
    return {
        // Sous le minimum, on n'affiche pas d'anciens résultats
        clients: active ? data : [],
        isLoading: active && isLoading,
        error: active ? error : null,
        active,
    };
}
