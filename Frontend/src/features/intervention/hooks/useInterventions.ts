import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { clientInterventionService } from '../services/clientInterventionService';
import type { InterventionClient } from '../types/clientIntervention.types';

type ListeChargee = { liste: InterventionClient[]; chargeeA: number };

// Loader défini hors du composant : référence stable, la liste n'est chargée
// qu'au montage puis à chaque reload(). L'instant du chargement est noté ici,
// hors du rendu (un rendu doit rester pur : pas de Date.now() dedans).
const loadInterventions = async (): Promise<ListeChargee> => ({
    liste: await clientInterventionService.getMyInterventions(),
    chargeeA: Date.now(),
});

export function useInterventions() {
    const { data, isLoading, error, reload } = useAsyncData<ListeChargee>(
        loadInterventions,
        { liste: [], chargeeA: 0 },
        'Impossible de charger vos interventions.',
    );

    const cancelIntervention = async (id: string) => {
        await clientInterventionService.cancelIntervention(id);
        reload();
    };

    // L'API renvoie la liste déjà triée (à venir, puis passées) : on la coupe
    // seulement en deux sections, sans rien retrier
    const aVenir = data.liste.filter(
        (i) => new Date(i.debut).getTime() >= data.chargeeA,
    );
    const passees = data.liste.filter(
        (i) => new Date(i.debut).getTime() < data.chargeeA,
    );

    return { aVenir, passees, isLoading, error, cancelIntervention };
}
