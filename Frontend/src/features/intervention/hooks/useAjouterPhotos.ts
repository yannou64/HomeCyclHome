import { useState } from 'react';
import { clientInterventionService } from '../services/clientInterventionService';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { refusPhotos } from '../../../shared/utils/limitesPhotos';

/**
 * Ajout de photos à une intervention (US-02), déclenché par le choix des
 * fichiers : les limites sont vérifiées avant l'envoi, puis le serveur les
 * revérifie. Renvoie vrai si les photos sont ajoutées.
 */
export function useAjouterPhotos(id: string) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const ajouter = async (fichiers: File[], reste: number) => {
        const refus = refusPhotos(fichiers, reste);
        if (refus) {
            setError(refus);
            return false;
        }
        setIsLoading(true);
        setError(null);
        try {
            await clientInterventionService.addPhotos(id, fichiers);
            return true;
        } catch (err: unknown) {
            setError(
                getApiErrorMessage(
                    err,
                    'Les photos n’ont pas pu être ajoutées.',
                ),
            );
            return false;
        } finally {
            setIsLoading(false);
        }
    };

    return { ajouter, isLoading, error };
}
