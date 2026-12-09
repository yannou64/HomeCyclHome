import { useState } from 'react';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';
import { technicienInterventionsService } from '../services/technicienInterventionsService';
import type { DeclarationPayload } from '../types/technicienIntervention.types';

/** Issue d'une déclaration, que l'écran sait lire. */
export type ResultatDeclaration =
    | { type: 'declaree' }
    | { type: 'plusPlanifiee'; message: string }
    | { type: 'echec' }; // message dans `error`

/**
 * Déclaration confirmée (US-02 « Confirmer la déclaration 2.0 ») : une
 * action déclenchée par « Confirmer la déclaration », état modifié dans la
 * fonction appelée (Frontend/CLAUDE.md, section 5).
 */
export function useDeclarerIntervention(interventionId: string) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const declarer = async (
        payload: DeclarationPayload,
    ): Promise<ResultatDeclaration> => {
        setIsLoading(true);
        setError(null);
        try {
            await technicienInterventionsService.declarer(
                interventionId,
                payload,
            );
            return { type: 'declaree' };
        } catch (err) {
            // CA06 : mise en conflit entre-temps par l'admin. Code métier
            // joint au 409 : on ne compare jamais le message.
            if (getApiErrorCode(err) === 'INTERVENTION_NON_PLANIFIEE') {
                return {
                    type: 'plusPlanifiee',
                    message: getApiErrorMessage(
                        err,
                        "Cette intervention n'est plus planifiée.",
                    ),
                };
            }
            // CA07 : rien n'a été enregistré ; le technicien peut réessayer
            setError(
                getApiErrorMessage(
                    err,
                    'La déclaration n’a pas pu être enregistrée. Réessayez.',
                ),
            );
            return { type: 'echec' };
        } finally {
            setIsLoading(false);
        }
    };

    return { declarer, isLoading, error };
}
