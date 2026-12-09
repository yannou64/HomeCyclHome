import { useState } from 'react';
import { adminInterventionsService } from '../services/adminInterventionsService';
import { getApiErrorMessage } from '../../../shared/utils/apiError';

/**
 * Décocher la clôture d'une intervention (US-03 « Rouvrir une intervention
 * clôturée 2.0 »), après la confirmation : action déclenchée par l'admin,
 * état local modifié dans la fonction appelée par le clic.
 */
export function useRouvrirIntervention(interventionId: string) {
    const [isEnvoi, setIsEnvoi] = useState(false);
    const [erreur, setErreur] = useState<string | null>(null);

    // true : la clôture est retirée ; false : refusée, le message s'affiche
    // (« pas, ou plus, clôturée » si un autre admin l'a déjà rouverte)
    const rouvrir = async (): Promise<boolean> => {
        setIsEnvoi(true);
        setErreur(null);
        try {
            await adminInterventionsService.rouvrir(interventionId);
            return true;
        } catch (err) {
            setErreur(
                getApiErrorMessage(err, "La clôture n'a pas été retirée."),
            );
            return false;
        } finally {
            setIsEnvoi(false);
        }
    };

    return { rouvrir, isEnvoi, erreur };
}
