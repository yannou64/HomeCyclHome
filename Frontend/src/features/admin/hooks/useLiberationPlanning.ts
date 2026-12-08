import { useState } from 'react';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { adminPlanningService } from '../services/adminPlanningService';
import type { ApercuLiberation, LibererPayload } from '../types/planning.types';

/**
 * Actions de l'écran de libération (« Libérer le planning d'un technicien
 * 2.0 ») :
 * - « Libérer les créneaux » (US-01) : envoie la plage à l'aperçu, qui la
 *   valide et compte ce qu'elle supprimerait. Rien n'est supprimé (CA15) :
 *   une plage valide ouvre l'avertissement (`avertissement`).
 *
 * Toutes les règles (passé, ordre, pas, plage vide) sont contrôlées par le
 * serveur : l'écran affiche son message de refus tel quel.
 */
export function useLiberationPlanning(technicienId: string) {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Plage validée et ses nombres : l'avertissement attend la décision de
    // l'admin (null : aucun avertissement ouvert)
    const [avertissement, setAvertissement] = useState<{
        saisie: LibererPayload;
        apercu: ApercuLiberation;
    } | null>(null);

    const valider = async (saisie: LibererPayload) => {
        setError(null);
        setIsSubmitting(true);
        try {
            const apercu = await adminPlanningService.apercuLiberation(
                technicienId,
                saisie,
            );
            setAvertissement({ saisie, apercu });
        } catch (err) {
            setError(
                getApiErrorMessage(err, 'La plage n’a pas pu être validée.'),
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return {
        isSubmitting,
        error,
        setError,
        valider,
        avertissement,
        fermerAvertissement: () => setAvertissement(null),
    };
}
