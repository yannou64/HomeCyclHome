import { useAuth } from '../../../app/providers/authContext/useAuth';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { interventionService } from '../services/interventionService';
import type { LimiteInterventions } from '../types/intervention.types';

// Loader stable : défini hors du composant
const loadLimite = () => interventionService.getLimite();

/**
 * Limite d'interventions du client, contrôlée à l'entrée du tunnel (US-01).
 * Seulement pour un client connecté (CA07) : sans session, aucun appel. Un
 * échec du comptage n'empêche rien : pas d'avertissement, la confirmation
 * rejouera la règle de toute façon (RG19).
 */
export function useLimiteInterventions() {
    const { isAuthenticated } = useAuth();
    const { data } = useAsyncData<LimiteInterventions | null>(
        loadLimite,
        null,
        'Impossible de vérifier vos interventions en cours.',
        { enabled: isAuthenticated },
    );
    return { limiteAtteinte: isAuthenticated && !!data?.limiteAtteinte };
}
