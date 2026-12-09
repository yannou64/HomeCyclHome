import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import styles from './ActionsFicheTechnicien.module.scss';

interface ActionsFicheTechnicienProps {
    declarable: boolean; // calculé par l'API : début passé (RG2)
    onDeclarer: () => void;
    onAnnuler: () => void; // ouvre l'écran « Explications » (annulation)
    onSignaler: () => void; // ouvre l'écran « Explications » (signalement)
}

/**
 * Actions de la fiche, tout en bas, après défilement, pour éviter une
 * fausse manipulation (RG12 de « Consulter mes interventions »).
 * - « Déclarer réalisée » reste inactif tant que l'heure de début n'est pas
 *   passée (CA04 de « Saisir le paiement ») : l'écran ne compare pas les
 *   heures lui-même, il lit `declarable`.
 * - « Annuler l'intervention » et « Signaler un problème » sont toujours
 *   actifs, avant comme après le début (RG2 de « Annuler une intervention
 *   ou signaler un problème ») : boutons secondaires (choix de Yannick du
 *   09/12/2026), sous l'action principale.
 */
export function ActionsFicheTechnicien({
    declarable,
    onDeclarer,
    onAnnuler,
    onSignaler,
}: ActionsFicheTechnicienProps) {
    return (
        <div className={styles.actions}>
            <CTAButton disabled={!declarable} onClick={onDeclarer}>
                Déclarer réalisée
            </CTAButton>
            <button
                type="button"
                className={styles.secondaire}
                onClick={onSignaler}
            >
                Signaler un problème
            </button>
            <button
                type="button"
                className={styles.secondaire}
                onClick={onAnnuler}
            >
                Annuler l’intervention
            </button>
        </div>
    );
}
