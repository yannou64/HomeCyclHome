import { useState } from 'react';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';
import { adminInterventionsService } from '../services/adminInterventionsService';
import type { CreerInterventionPourClientPayload } from '../types/creationIntervention.types';

// Issue d'une confirmation : créée ; horaire pris entre-temps (retour au
// calendrier, CA08) ; ou autre refus (message sur le récapitulatif)
export type IssueCreation =
    | { issue: 'creee' }
    | { issue: 'horaire-indisponible' | 'refusee'; message: string };

/**
 * Confirmation d'une intervention créée par l'admin (US-03 « Confirmer
 * l'intervention pour le client 2.0 ») : action de l'admin. Le message d'un
 * refus est rendu à la page, qui l'affiche là où l'admin se retrouve.
 */
export function useCreerInterventionPourClient() {
    const [isEnvoi, setIsEnvoi] = useState(false);

    const creer = async (
        payload: CreerInterventionPourClientPayload,
    ): Promise<IssueCreation> => {
        setIsEnvoi(true);
        try {
            await adminInterventionsService.creerPourClient(payload);
            return { issue: 'creee' };
        } catch (err) {
            const message = getApiErrorMessage(
                err,
                'L’intervention n’a pas été créée.',
            );
            // L'écran réagit au code, jamais au texte du message
            return getApiErrorCode(err) === 'HORAIRE_INDISPONIBLE'
                ? { issue: 'horaire-indisponible', message }
                : { issue: 'refusee', message };
        } finally {
            setIsEnvoi(false);
        }
    };

    return { creer, isEnvoi };
}
