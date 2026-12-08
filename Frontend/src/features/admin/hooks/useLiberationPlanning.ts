import { useState } from 'react';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { adminPlanningService } from '../services/adminPlanningService';
import type { ApercuLiberation, LibererPayload } from '../types/planning.types';
import { messageLiberation } from '../utils/messagePlanification';

/** Plage validée et ses nombres : l'avertissement attend la décision. */
export type AvertissementLiberation = {
    saisie: LibererPayload;
    apercu: ApercuLiberation;
};

/**
 * Actions de l'écran de libération (« Libérer le planning d'un technicien
 * 2.0 ») :
 * - « Libérer les créneaux » (US-01) : envoie la plage à l'aperçu, qui la
 *   valide et compte ce qu'elle supprimerait. Rien n'est supprimé (CA15) :
 *   une plage valide ouvre l'avertissement (`avertissement`) ;
 * - confirmation dans l'avertissement (US-02) : libère la plage, puis
 *   affiche le résultat et fait recharger le planning (`version`) ;
 * - annulation : ferme l'avertissement, aucune requête (CA04).
 *
 * Toutes les règles (passé, ordre, pas, plage vide) sont contrôlées par le
 * serveur : l'écran affiche son message de refus tel quel.
 */
export function useLiberationPlanning(technicienId: string) {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmation, setConfirmation] = useState<string | null>(null);
    const [avertissement, setAvertissement] =
        useState<AvertissementLiberation | null>(null);
    // Augmente à chaque libération : le planning affiché se recharge
    const [version, setVersion] = useState(0);

    // Toute nouvelle saisie ou action efface les messages de la précédente
    const reinitialiserMessages = () => {
        setError(null);
        setConfirmation(null);
    };

    const valider = async (saisie: LibererPayload) => {
        reinitialiserMessages();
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

    // Appelée par la fenêtre, qui affiche elle-même une erreur (elle reste
    // ouverte) : l'exception remonte
    const confirmer = async () => {
        if (!avertissement) return;
        const resultat = await adminPlanningService.liberer(technicienId, {
            ...avertissement.saisie,
            confirmation: true,
        });
        setAvertissement(null);
        setConfirmation(messageLiberation(resultat));
        setVersion((v) => v + 1);
    };

    return {
        isSubmitting,
        error,
        setError,
        confirmation,
        reinitialiserMessages,
        valider,
        avertissement,
        annuler: () => setAvertissement(null),
        confirmer,
        version,
    };
}
