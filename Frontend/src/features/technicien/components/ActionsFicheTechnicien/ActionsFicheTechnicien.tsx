import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import styles from './ActionsFicheTechnicien.module.scss';

interface ActionsFicheTechnicienProps {
    declarable: boolean; // calculé par l'API : début passé (RG2)
    onDeclarer: () => void;
}

/**
 * Actions de la fiche, tout en bas, après défilement, pour éviter une
 * fausse manipulation (RG12 de « Consulter mes interventions »).
 * « Déclarer réalisée » reste inactif tant que l'heure de début n'est pas
 * passée (CA04 de « Saisir le paiement ») : l'écran ne compare pas les
 * heures lui-même, il lit `declarable`. Annuler et Signaler arriveront avec
 * leur cas d'utilisation.
 */
export function ActionsFicheTechnicien({
    declarable,
    onDeclarer,
}: ActionsFicheTechnicienProps) {
    return (
        <div className={styles.actions}>
            <CTAButton disabled={!declarable} onClick={onDeclarer}>
                Déclarer réalisée
            </CTAButton>
        </div>
    );
}
