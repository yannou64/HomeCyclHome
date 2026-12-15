import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReservation } from '../../../../app/providers/reservationContext/useReservation';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { EtapeTunnel } from '../../../../shared/components/EtapeTunnel/EtapeTunnel';
import styles from './AuthStep.module.scss';

/**
 * Étape de connexion du tunnel, pour un client non connecté. Le titre et les
 * deux boutons suffisent : plus de texte d'explication (règle « Sobriété des
 * textes »). Les boutons sont en bas de la card, comme aux autres étapes.
 */
export function AuthStep() {
    const { savePendingToStorage, goToStep } = useReservation();
    const navigate = useNavigate();

    // Sauvegarde le tunnel dans le localStorage dès que ce composant est monté.
    // Moment choisi délibérément : l'utilisateur est non-connecté et va quitter la page.
    useEffect(() => {
        savePendingToStorage();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <EtapeTunnel
            titre="Connectez-vous pour finaliser"
            actions={
                <>
                    <CTAButton onClick={() => navigate('/login')}>
                        Se connecter
                    </CTAButton>
                    <button
                        type="button"
                        className={styles.secondaire}
                        onClick={() => navigate('/inscription')}
                    >
                        Créer un compte
                    </button>
                </>
            }
            onRetour={() => goToStep('creneau')}
        />
    );
}
