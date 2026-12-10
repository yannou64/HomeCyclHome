import { useState } from 'react';
import { useReservation } from '../../../../app/providers/reservationContext/useReservation';
import { useAuth } from '../../../../app/providers/authContext/useAuth';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { CalendrierHoraires } from '../../../../shared/components/CalendrierHoraires/CalendrierHoraires';
import type { Horaire } from '../../../../shared/types/horaire.types';
import { formatRecapitulatif } from '../../../../shared/utils/horaires';
import { useHoraires } from '../../hooks/useHoraires';
import styles from './CreneauSelector.module.scss';

/**
 * Étape créneau du tunnel : charge les horaires de la zone et du forfait
 * choisis, puis affiche le calendrier, ou le message « aucun créneau » (RG18).
 * Le récapitulatif énonce l'horaire choisi (CA11 de « Choisir un horaire et
 * voir la plage occupée ») et Continuer le mémorise (CA13).
 */
export function CreneauSelector() {
    const { zone, forfait, goToStep, setCreneau } = useReservation();
    const { isAuthenticated } = useAuth();
    const { periode, horaires, isLoading, error } = useHoraires(
        zone?.zoneId ?? '',
        forfait?.forfaitId ?? '',
    );
    // Un seul horaire sélectionné, remplacé à chaque clic (CA10)
    const [selection, setSelection] = useState<Horaire | null>(null);

    // CA13 : l'horaire est mémorisé dans la réservation en cours, puis le
    // tunnel passe à la connexion si besoin, sinon à la confirmation
    const continuer = () => {
        if (!selection) return;
        setCreneau({ dateDebut: selection.debut, dateFin: selection.fin });
        goToStep(isAuthenticated ? 'confirmation' : 'auth');
    };

    if (isLoading)
        return <p className={styles.statusText}>Chargement des horaires...</p>;
    if (error) return <p className={styles.errorText}>{error}</p>;

    return (
        <div className={styles.container}>
            <h2 className={styles.sectionTitle}>Choisissez votre créneau</h2>

            {horaires.length > 0 ? (
                <CalendrierHoraires
                    periode={periode}
                    horaires={horaires}
                    selection={selection}
                    onSelection={setSelection}
                />
            ) : (
                // Texte exact de la spec (US-02, CA19)
                <p className={styles.statusText}>
                    Aucun créneau disponible sur les 30 prochains jours.
                </p>
            )}

            <div className={styles.actions}>
                {horaires.length > 0 && (
                    <>
                        {selection && (
                            <p className={styles.recapitulatif}>
                                Votre créneau :
                                <strong>
                                    {formatRecapitulatif(selection)}
                                </strong>
                            </p>
                        )}
                        <CTAButton
                            onClick={continuer}
                            disabled={!selection}
                            className={styles.ctaFullWidth}
                        >
                            Continuer
                        </CTAButton>
                    </>
                )}
                {/* Étape précédente du tunnel : sous le bouton principal */}
                <button
                    className={styles.backButton}
                    onClick={() => goToStep('cycle')}
                >
                    Retour
                </button>
            </div>
        </div>
    );
}
