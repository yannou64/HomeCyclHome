import styles from './ConfirmationAnnulation.module.scss';

interface ConfirmationAnnulationProps {
    isEnvoi: boolean;
    onRetour: () => void; // renoncer : rien n'est envoyé au serveur
    onConfirmer: () => void;
}

/**
 * Confirmation de l'annulation par l'admin (US-03 « Annuler une intervention
 * par l'admin 2.0 », CA02 et CA03, vérifiés à l'écran), dans le dialogue
 * « Modifier le statut » lui-même, jamais dans un second dialogue (règles
 * d'interface). Même forme que la confirmation du client
 * (intervention/components/AnnulationIntervention).
 */
export function ConfirmationAnnulation({
    isEnvoi,
    onRetour,
    onConfirmer,
}: ConfirmationAnnulationProps) {
    return (
        <div className={styles.confirmation} role="alert">
            {/* CA02 : l'annulation est définitive (RG7) */}
            <p className={styles.message}>
                Annuler cette intervention ? Cette action est{' '}
                <strong>définitive</strong> : ses créneaux seront libérés.
            </p>
            {/* L'action principale est elle-même une annulation : le
                renoncement s'appelle « Retour » (règles d'interface) */}
            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.retour}
                    onClick={onRetour}
                    disabled={isEnvoi}
                >
                    Retour
                </button>
                <button
                    type="button"
                    className={styles.confirmer}
                    onClick={onConfirmer}
                    disabled={isEnvoi}
                >
                    {isEnvoi ? 'Annulation…' : 'Confirmer l’annulation'}
                </button>
            </div>
        </div>
    );
}
