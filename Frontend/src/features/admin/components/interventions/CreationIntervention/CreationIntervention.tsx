import { usePreremplissage } from '../../../hooks/usePreremplissage';
import { PreparationForm } from '../PreparationForm/PreparationForm';
import styles from './CreationIntervention.module.scss';

interface CreationInterventionProps {
    // Intervention en conflit d'où part la création, ou null depuis l'onglet
    // Interventions (déclencheurs du cas d'utilisation)
    depuisId: string | null;
    onRetour: () => void; // vers la fiche d'origine, ou vers la liste
}

/**
 * Page unique de création d'une intervention pour un client (« (Admin)
 * Créer une intervention pour un client 2.0 », choix de Yannick du
 * 10/12/2026). Depuis un conflit, le formulaire attend les valeurs reprises
 * (RG3) avant de s'afficher : il s'initialise une seule fois avec elles.
 */
export function CreationIntervention({
    depuisId,
    onRetour,
}: CreationInterventionProps) {
    const { preremplissage, isLoading, error } = usePreremplissage(depuisId);
    const enAttente = depuisId !== null && preremplissage === null;

    return (
        <div className={styles.wrapper}>
            {/* « ← Retour » en haut à gauche (règles d'interface) */}
            <button type="button" className={styles.retour} onClick={onRetour}>
                ← Retour
            </button>
            <h2 className={styles.titre}>Nouvelle intervention</h2>

            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            {isLoading && <p className={styles.info}>Chargement…</p>}

            {!enAttente && (
                <PreparationForm
                    preremplissage={preremplissage}
                    onAnnuler={onRetour}
                />
            )}
        </div>
    );
}
