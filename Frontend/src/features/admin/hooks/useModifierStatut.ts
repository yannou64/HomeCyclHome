import { useState } from 'react';
import { adminInterventionsService } from '../services/adminInterventionsService';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';
import type { ModifierStatutPayload } from '../types/adminIntervention.types';

// Issue d'un enregistrement, pour que le dialogue réagisse : fermer, ou
// rester ouvert avec le message
export type IssueModification = 'ok' | 'statut-modifie' | 'erreur';

/**
 * Enregistrement d'une transition (US-04 « Appliquer et tracer la
 * transition 2.0 ») : action déclenchée par l'admin, état local modifié dans
 * la fonction appelée par le clic.
 */
export function useModifierStatut(interventionId: string) {
    const [isEnvoi, setIsEnvoi] = useState(false);
    const [erreur, setErreur] = useState<string | null>(null);

    const enregistrer = async (
        payload: ModifierStatutPayload,
    ): Promise<IssueModification> => {
        setIsEnvoi(true);
        setErreur(null);
        try {
            await adminInterventionsService.modifierStatut(
                interventionId,
                payload,
            );
            return 'ok';
        } catch (err) {
            // Message de l'API (« Ce statut vient d'être modifié », motif
            // obligatoire…) ; le code distingue le statut changé entre-temps
            setErreur(
                getApiErrorMessage(err, "Le statut n'a pas été modifié."),
            );
            return getApiErrorCode(err) === 'STATUT_MODIFIE'
                ? 'statut-modifie'
                : 'erreur';
        } finally {
            setIsEnvoi(false);
        }
    };

    return { enregistrer, isEnvoi, erreur };
}
