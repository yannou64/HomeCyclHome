import type { ActionFiche } from '../../../types/adminIntervention.types';
import styles from './FicheActions.module.scss';

interface FicheActionsProps {
    actions: ActionFiche[]; // décidées par l'API selon le statut (RG12)
    // Bouton secondaire (contour) : la clôture, en bas de la fiche
    secondaire?: boolean;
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
    // Corriger le paiement et clôturer (choix de Yannick du 09/12/2026)
    cloturer: 'Contrôler le paiement',
    'decocher-cloture': 'Décocher la clôture',
};

/**
 * Actions de la fiche (RG12) : seulement celles que l'API permet pour ce
 * statut ; aucune pour une annulée. Chacune ouvre un autre cas d'utilisation
 * de l'épique : désactivées (« Disponible prochainement ») tant qu'il n'est
 * pas livré (écart du 07/12/2026). Toutes sont livrées : « Modifier le
 * statut », « Créer une nouvelle intervention », « Contrôler le paiement »
 * et « Décocher la clôture ».
 */
export function FicheActions({
    actions,
    secondaire,
    onAction,
}: FicheActionsProps) {
    if (actions.length === 0) return null;

    return (
        <div className={styles.actions}>
            {actions.map((a) => {
                const livree = ACTIONS_LIVREES.includes(a);
                return (
                    <button
                        key={a}
                        type="button"
                        className={
                            secondaire ? styles.boutonSecondaire : styles.bouton
                        }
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
