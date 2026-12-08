import type { ActionFiche } from '../../../types/adminIntervention.types';
import styles from './FicheActions.module.scss';

interface FicheActionsProps {
    actions: ActionFiche[]; // décidées par l'API selon le statut (RG12)
    // Bouton secondaire (contour) : la clôture, en bas de la fiche
    secondaire?: boolean;
}

const LIBELLES: Record<ActionFiche, string> = {
    'modifier-statut': 'Modifier le statut',
    'creer-intervention': 'Créer une nouvelle intervention',
    cloturer: 'Clôturer',
    'decocher-cloture': 'Décocher la clôture',
};

/**
 * Actions de la fiche (RG12) : seulement celles que l'API permet pour ce
 * statut ; aucune pour une annulée. Chacune ouvre un autre cas d'utilisation
 * de l'épique : désactivées (« Disponible prochainement ») tant qu'il n'est
 * pas livré (écart du 07/12/2026).
 */
export function FicheActions({ actions, secondaire }: FicheActionsProps) {
    if (actions.length === 0) return null;

    return (
        <div className={styles.actions}>
            {actions.map((a) => (
                <button
                    key={a}
                    type="button"
                    className={
                        secondaire ? styles.boutonSecondaire : styles.bouton
                    }
                    disabled
                    title="Disponible prochainement"
                >
                    {LIBELLES[a]}
                </button>
            ))}
        </div>
    );
}
