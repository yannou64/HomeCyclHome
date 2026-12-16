import { useState } from 'react';
import { useReservation } from '../../../../app/providers/reservationContext/useReservation';
import { useAuth } from '../../../../app/providers/authContext/useAuth';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { CalendrierHoraires } from '../../../../shared/components/CalendrierHoraires/CalendrierHoraires';
import { EtapeTunnel } from '../../../../shared/components/EtapeTunnel/EtapeTunnel';
import type { Horaire } from '../../../../shared/types/horaire.types';
import { useHoraires } from '../../hooks/useHoraires';
import styles from './CreneauSelector.module.scss';

/**
 * Étape créneau du tunnel : charge les horaires de la zone et du forfait
 * choisis, puis affiche le calendrier, ou le message « aucun créneau » (RG18).
 * Continuer mémorise l'horaire choisi (CA13 de « Choisir un horaire et voir la
 * plage occupée »). Plus de récapitulatif « Votre créneau » sous le
 * calendrier : la plage colorée montre déjà la sélection (CA11 supprimé le
 * 15/12/2026, règle « Sobriété des textes »).
 */
export function CreneauSelector() {
    const { zone, forfait, goToStep, setCreneau } = useReservation();
    const { isAuthenticated } = useAuth();
    const { periode, horaires, grille, isLoading, error } = useHoraires(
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
        <EtapeTunnel
            titre="Choisissez votre créneau"
            // Sans horaire, pas de Continuer : seul le lien Retour reste.
            // La grille n'existe que s'il y a des horaires (null sinon) :
            // la tester suffit, et garantit qu'elle est passée au calendrier
            actions={
                grille && (
                    <CTAButton onClick={continuer} disabled={!selection}>
                        Continuer
                    </CTAButton>
                )
            }
            onRetour={() => goToStep('cycle')}
        >
            {grille ? (
                <CalendrierHoraires
                    periode={periode}
                    horaires={horaires}
                    grille={grille}
                    selection={selection}
                    onSelection={setSelection}
                />
            ) : (
                // Texte exact de la spec (US-02, CA19)
                <p className={styles.statusText}>
                    Aucun créneau disponible sur les 30 prochains jours.
                </p>
            )}
        </EtapeTunnel>
    );
}
