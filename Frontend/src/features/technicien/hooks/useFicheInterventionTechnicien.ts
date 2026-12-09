import { useCallback } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';
import { technicienInterventionsService } from '../services/technicienInterventionsService';
import type { FicheInterventionTechnicien } from '../types/technicienIntervention.types';

/**
 * Résultat du chargement de la fiche. Le refus « plus planifiée » (CA02) n'est
 * pas une erreur comme les autres : l'écran doit revenir à la liste avec le
 * message. useAsyncData ne garde d'une erreur qu'un texte fixe ; le loader
 * transforme donc ce refus précis en résultat, que l'écran sait lire.
 */
export type ChargementFiche =
    | { type: 'fiche'; fiche: FicheInterventionTechnicien }
    | { type: 'plusPlanifiee'; message: string };

export function useFicheInterventionTechnicien(id: string) {
    // Loader stable tant que l'id ne change pas (Frontend/CLAUDE.md, section 5)
    const loader = useCallback(async (): Promise<ChargementFiche> => {
        try {
            const fiche = await technicienInterventionsService.getFiche(id);
            return { type: 'fiche', fiche };
        } catch (err) {
            // Code métier joint au 409 par l'API : on ne compare jamais le message
            if (getApiErrorCode(err) === 'INTERVENTION_NON_PLANIFIEE') {
                return {
                    type: 'plusPlanifiee',
                    message: getApiErrorMessage(
                        err,
                        "Cette intervention n'est plus planifiée.",
                    ),
                };
            }
            // 403, 404, réseau : useAsyncData affichera le message générique
            throw err;
        }
    }, [id]);

    const { data, isLoading, error } = useAsyncData<ChargementFiche | null>(
        loader,
        null,
        "Impossible d'ouvrir cette intervention.",
    );
    return { chargement: data, isLoading, error };
}
