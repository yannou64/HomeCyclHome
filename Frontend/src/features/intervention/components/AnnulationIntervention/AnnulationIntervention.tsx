import { useState } from 'react';
import { useAnnulerIntervention } from '../../hooks/useAnnulerIntervention';
import { formatDate } from '../../utils/formatIntervention';
import styles from './AnnulationIntervention.module.scss';

interface AnnulationInterventionProps {
    interventionId: string;
    debut: string; // ISO 8601, pour le message de confirmation
    onAnnulee: () => void;
}

/**
 * Bas du dialogue de détail (US-03) : le bouton « Annuler l'intervention »,
 * puis la confirmation, dans le même dialogue (CA07). Si le client renonce,
 * rien n'est envoyé au serveur. Rendu seulement pour une intervention que le
 * serveur déclare annulable (RG5).
 */
export function AnnulationIntervention({
    interventionId,
    debut,
    onAnnulee,
}: AnnulationInterventionProps) {
    const [confirmation, setConfirmation] = useState(false);
    const { annuler, isLoading, error } =
        useAnnulerIntervention(interventionId);

    const confirmer = async () => {
        if (await annuler()) onAnnulee();
    };

    if (!confirmation) {
        return (
            <div className={styles.actions}>
                <button
                    className={styles.demande}
                    onClick={() => setConfirmation(true)}
                >
                    Annuler l&apos;intervention
                </button>
            </div>
        );
    }

    return (
        <div className={styles.confirmation} role="alert">
            <p className={styles.message}>
                Annuler l&apos;intervention du{' '}
                <strong>{formatDate(debut)}</strong> ? Cette action est{' '}
                <strong>irréversible</strong> : le créneau sera libéré.
            </p>
            {error && <p className={styles.error}>{error}</p>}
            {/* L'action principale est elle-même une annulation : le
                renoncement s'appelle « Retour » (règles d'interface) */}
            <div className={styles.actions}>
                <button
                    className={styles.retour}
                    onClick={() => setConfirmation(false)}
                    disabled={isLoading}
                >
                    Retour
                </button>
                <button
                    className={styles.confirmer}
                    onClick={() => void confirmer()}
                    disabled={isLoading}
                >
                    {isLoading ? 'Annulation…' : 'Confirmer l’annulation'}
                </button>
            </div>
        </div>
    );
}
