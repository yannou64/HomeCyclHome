import { useState } from 'react';
import { clientInterventionService } from '../services/clientInterventionService';
import { getApiErrorMessage } from '../../../shared/utils/apiError';

/**
 * Annulation d'une intervention par son client (US-03), déclenchée par la
 * confirmation : état local isLoading / error modifié dans l'action.
 * Renvoie vrai si l'annulation est faite.
 */
export function useAnnulerIntervention(id: string) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const annuler = async (): Promise<boolean> => {
        setIsLoading(true);
        setError(null);
        try {
            await clientInterventionService.cancelIntervention(id);
            return true;
        } catch (err: unknown) {
            setError(
                getApiErrorMessage(err, 'L’annulation n’a pas pu être faite.'),
            );
            return false;
        } finally {
            setIsLoading(false);
        }
    };

    return { annuler, isLoading, error };
}
