import { useReservation } from '../../../../app/providers/reservationContext/useReservation';
import { useHoraires } from '../../hooks/useHoraires';
import { CalendrierHoraires } from '../CalendrierHoraires/CalendrierHoraires';
import styles from './CreneauSelector.module.scss';

/**
 * Étape créneau du tunnel : charge les horaires de la zone et du forfait
 * choisis, puis affiche le calendrier, ou le message « aucun créneau » (RG18).
 */
export function CreneauSelector() {
    const { zone, forfait, goToStep } = useReservation();
    const { periode, horaires, isLoading, error } = useHoraires(
        zone?.zoneId ?? '',
        forfait?.forfaitId ?? '',
    );

    if (isLoading)
        return <p className={styles.statusText}>Chargement des horaires...</p>;
    if (error) return <p className={styles.errorText}>{error}</p>;

    return (
        <div className={styles.container}>
            <h2 className={styles.sectionTitle}>Choisissez votre créneau</h2>

            {horaires.length > 0 ? (
                <CalendrierHoraires periode={periode} horaires={horaires} />
            ) : (
                <>
                    {/* Texte exact de la spec (US-02, CA19) */}
                    <p className={styles.statusText}>
                        Aucun créneau disponible sur les 30 prochains jours.
                    </p>
                    <div className={styles.actions}>
                        <button
                            className={styles.backButton}
                            onClick={() => goToStep('cycle')}
                        >
                            Retour
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
