import { useState } from 'react';
import { adminInterventionsService } from '../services/adminInterventionsService';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';

// Refus qui viennent d'un état changé depuis l'ouverture de la fiche : elle
// doit être relue (RG3, RG13). JUSTIFICATION_OBLIGATOIRE n'arrive qu'au
// clic direct : un écart est apparu depuis (paiement corrigé ailleurs) ; la
// fiche relue fait ouvrir la fenêtre au prochain clic (RG8).
const CODES_PERIMES = [
    'INTERVENTION_MODIFIEE',
    'CLOTURE_IMPOSSIBLE',
    'JUSTIFICATION_OBLIGATOIRE',
];

/**
 * Le bouton « Clôturer » de la fiche (US-02 « Clôturer une intervention
 * 2.0 ») : action déclenchée par l'admin, état local modifié dans la
 * fonction appelée par le clic. Sert au clic direct (sans écart, CA05) et à
 * la fenêtre de justification (avec écart, CA06).
 */
export function useCloturerIntervention(
    interventionId: string,
    onPerime: () => void, // changé entre-temps : la fiche se recharge
) {
    const [isEnvoi, setIsEnvoi] = useState(false);
    const [erreur, setErreur] = useState<string | null>(null);
    // L'état a changé entre-temps : le geste ne sert plus
    const [perime, setPerime] = useState(false);

    // true : clôturée ; false : refusée, le message s'affiche
    const cloturer = async (justification?: string): Promise<boolean> => {
        setIsEnvoi(true);
        setErreur(null);
        try {
            await adminInterventionsService.cloturer(
                interventionId,
                justification,
            );
            return true;
        } catch (err) {
            setErreur(
                getApiErrorMessage(err, "L'intervention n'a pas été clôturée."),
            );
            const code = getApiErrorCode(err);
            if (code && CODES_PERIMES.includes(code)) {
                setPerime(true);
                onPerime();
            }
            return false;
        } finally {
            setIsEnvoi(false);
        }
    };

    return { cloturer, isEnvoi, erreur, perime };
}
