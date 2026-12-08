import styles from './ActionsTechnicien.module.scss';

interface ActionsTechnicienProps {
    onLiberer: () => void;
    onPlanifier: () => void;
}

/**
 * Actions de la page d'un technicien : *Libérer le planning* et *Planifier*
 * (RG7 : chacun ouvre son propre écran). Sur la ligne de « ← Retour », à
 * droite, pour laisser la hauteur au planning (choix de Yannick du
 * 24/11/2026).
 *
 * *Libérer le planning* ouvre l'écran de libération (« Libérer le planning
 * d'un technicien 2.0 », livré en S4 ; CA12 de « Consulter le calendrier et
 * la journée d'un technicien 2.0 », écart du 24/11/2026).
 */
export function ActionsTechnicien({
    onLiberer,
    onPlanifier,
}: ActionsTechnicienProps) {
    return (
        <div className={styles.actions}>
            <button
                type="button"
                className={styles.boutonLiberer}
                onClick={onLiberer}
            >
                Libérer le planning
            </button>
            <button
                type="button"
                className={styles.boutonPlanifier}
                onClick={onPlanifier}
            >
                Planifier
            </button>
        </div>
    );
}
