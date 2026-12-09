import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { technicienInterventionsService } from '../services/technicienInterventionsService';
import type { MesInterventionsTechnicien } from '../types/technicienIntervention.types';

// Loader défini hors du hook : il est stable, useAsyncData ne recharge pas en
// boucle (Frontend/CLAUDE.md, section 5)
const loadMesInterventions = () =>
    technicienInterventionsService.getMesInterventions();

/**
 * Liste du technicien. RG14 : chargée à chaque affichage (le composant est
 * remonté à chaque visite de la page) et rechargée à la demande par
 * `reload` (« tirer pour actualiser »).
 */
export function useMesInterventionsTechnicien() {
    // null tant que le premier chargement n'est pas arrivé : l'écran distingue
    // le premier chargement (message) d'une actualisation (liste conservée)
    const { data, isLoading, error, reload } =
        useAsyncData<MesInterventionsTechnicien | null>(
            loadMesInterventions,
            null,
            'Impossible de charger vos interventions.',
        );
    return { sections: data, isLoading, error, reload };
}
