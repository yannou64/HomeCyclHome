import { useState } from 'react';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';
import { technicienInterventionsService } from '../services/technicienInterventionsService';
import type { MiseEnConflitPayload } from '../types/technicienIntervention.types';

/** Issue d'une annulation ou d'un signalement, que l'écran sait lire. */
export type ResultatMiseEnConflit =
    | { type: 'transmise' }
    | { type: 'plusPlanifiee'; message: string }
    | { type: 'echec' }; // message dans `error`

/**
 * Annulation ou signalement confirmé depuis l'écran « Explications » : une
 * action déclenchée par le bouton principal, état modifié dans la fonction
 * appelée (Frontend/CLAUDE.md, section 5). Même forme que
 * `useDeclarerIntervention`.
 */
export function useMettreEnConflit(interventionId: string) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const envoyer = async (
        payload: MiseEnConflitPayload,
    ): Promise<ResultatMiseEnConflit> => {
        setIsLoading(true);
        setError(null);
        try {
            await technicienInterventionsService.mettreEnConflit(
                interventionId,
                payload,
            );
            return { type: 'transmise' };
        } catch (err) {
            // Plus planifiée (déclarée, ou mise en conflit par l'admin) : le
            // code métier joint au 409, jamais le message comparé
            if (getApiErrorCode(err) === 'INTERVENTION_NON_PLANIFIEE') {
                return {
                    type: 'plusPlanifiee',
                    message: getApiErrorMessage(
                        err,
                        "Cette intervention n'est plus planifiée.",
                    ),
                };
            }
            // Motif refusé par le serveur (RG3) ou panne : message affiché
            // sur l'écran, le technicien corrige ou réessaie
            setError(
                getApiErrorMessage(err, 'L’envoi n’a pas abouti. Réessayez.'),
            );
            return { type: 'echec' };
        } finally {
            setIsLoading(false);
        }
    };

    return { envoyer, isLoading, error };
}
