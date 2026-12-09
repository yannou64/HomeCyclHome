import { useCallback, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';
import { technicienInterventionsService } from '../services/technicienInterventionsService';
import type {
    DeclarationPayload,
    SaisieDeclaration,
} from '../types/technicienIntervention.types';

/**
 * Résultat du chargement de la saisie. Comme pour la fiche, le refus « plus
 * planifiée » (mise en conflit entre-temps par l'admin) n'est pas une
 * erreur comme les autres : l'écran revient à la liste avec le message.
 */
export type ChargementSaisie =
    | { type: 'saisie'; saisie: SaisieDeclaration }
    | { type: 'plusPlanifiee'; message: string };

/** Issue d'une vérification, que l'écran sait lire. */
export type ResultatVerification =
    | { type: 'valide' }
    | { type: 'plusPlanifiee'; message: string }
    | { type: 'refusee' }; // message dans `error`

// Le refus « plus planifiée » à partir d'une erreur de l'API, ou null
function plusPlanifiee(err: unknown): string | null {
    return getApiErrorCode(err) === 'INTERVENTION_NON_PLANIFIEE'
        ? getApiErrorMessage(err, "Cette intervention n'est plus planifiée.")
        : null;
}

/**
 * Écran « Déclarer le paiement » (US-01 « Saisir le paiement de
 * l'intervention 2.0 ») : charge le prix et les modes, puis vérifie la
 * saisie auprès du serveur avant la confirmation (séquence, étapes 13 à 16).
 */
export function useDeclarationPaiement(interventionId: string) {
    // Chargement : loader stable tant que l'id ne change pas
    const loader = useCallback(async (): Promise<ChargementSaisie> => {
        try {
            const saisie =
                await technicienInterventionsService.getSaisieDeclaration(
                    interventionId,
                );
            return { type: 'saisie', saisie };
        } catch (err) {
            const message = plusPlanifiee(err);
            if (message) return { type: 'plusPlanifiee', message };
            // 403, 404, début non passé, réseau : message générique
            throw err;
        }
    }, [interventionId]);

    const chargement = useAsyncData<ChargementSaisie | null>(
        loader,
        null,
        "Impossible d'ouvrir la saisie du paiement.",
    );

    // Vérification : une action déclenchée par « Valider »
    // (Frontend/CLAUDE.md, section 5 : état modifié dans la fonction appelée)
    const [isVerifying, setIsVerifying] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const verifier = async (
        payload: DeclarationPayload,
    ): Promise<ResultatVerification> => {
        setIsVerifying(true);
        setError(null);
        try {
            await technicienInterventionsService.verifierDeclaration(
                interventionId,
                payload,
            );
            return { type: 'valide' };
        } catch (err) {
            const message = plusPlanifiee(err);
            if (message) return { type: 'plusPlanifiee', message };
            // Montant ou mode refusé (400), début non passé (409) : le
            // message précis du serveur s'affiche sous le formulaire
            setError(
                getApiErrorMessage(err, 'La saisie n’a pas pu être vérifiée.'),
            );
            return { type: 'refusee' };
        } finally {
            setIsVerifying(false);
        }
    };

    return {
        chargement: chargement.data,
        isLoading: chargement.isLoading,
        loadError: chargement.error,
        verifier,
        isVerifying,
        error,
    };
}
