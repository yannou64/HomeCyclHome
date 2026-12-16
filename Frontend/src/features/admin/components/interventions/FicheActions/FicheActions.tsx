import type { ActionFiche } from '../../../types/adminIntervention.types';
import styles from './FicheActions.module.scss';

interface FicheActionsProps {
    actions: ActionFiche[]; // décidées par l'API selon le statut (RG12)
    // Appelé au clic d'une action dont le cas d'utilisation est livré
    onAction?: (action: ActionFiche) => void;
}

// Actions dont le cas d'utilisation est livré ; les autres restent
// désactivées (écart du 07/12/2026)
const ACTIONS_LIVREES: ActionFiche[] = [
    'modifier-statut',
    'creer-intervention',
    'cloturer',
    'decocher-cloture',
];

const LIBELLES: Record<ActionFiche, string> = {
    'modifier-statut': 'Modifier le statut',
    'creer-intervention': 'Créer une nouvelle intervention',
    // Affichées par FicheCloture, en bas de la fiche, pas ici
    cloturer: 'Clôturer',
    'decocher-cloture': 'Décocher la clôture',
};

/**
 * Actions de la fiche (RG12) : seulement celles que l'API permet pour ce
 * statut ; aucune pour une annulée. Chacune ouvre un autre cas d'utilisation
 * de l'épique : désactivées (« Disponible prochainement ») tant qu'il n'est
 * pas livré (écart du 07/12/2026). Toutes sont livrées : « Modifier le
 * statut » et « Créer une nouvelle intervention » ; les actions de clôture
 * ont leurs propres boutons, en bas de la fiche (FicheCloture).
 */
export function FicheActions({ actions, onAction }: FicheActionsProps) {
    if (actions.length === 0) return null;

    return (
        <div className={styles.actions}>
            {actions.map((a) => {
                const livree = ACTIONS_LIVREES.includes(a);
                return (
                    <button
                        key={a}
                        type="button"
                        className={styles.bouton}
                        disabled={!livree}
                        title={livree ? undefined : 'Disponible prochainement'}
                        onClick={livree ? () => onAction?.(a) : undefined}
                    >
                        {LIBELLES[a]}
                    </button>
                );
            })}
        </div>
    );
}
