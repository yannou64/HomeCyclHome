import { useState } from 'react';
import { useAuth } from '../../../../app/providers/authContext/useAuth';
import { useReservation } from '../../../../app/providers/reservationContext/useReservation';
import type {
    CycleBooking,
    ForfaitInfo,
} from '../../../../app/providers/reservationContext/types/reservation.types';
import { CycleSelector } from '../../../cycle/components/CycleSelector/CycleSelector';
import { ForfaitSelector } from '../../../forfait/components/ForfaitSelector/ForfaitSelector';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { EtapeTunnel } from '../../../../shared/components/EtapeTunnel/EtapeTunnel';
import { Form } from '../../../../shared/components/Form/Form';
import { useReferentiel } from '../../../cycle/hooks/useReferentiel';
import { useForfaits } from '../../hooks/useForfaits';
import { useUserCyclesForReservation } from '../../hooks/useUserCyclesForReservation';
import styles from './CycleEtForfaitForm.module.scss';

export function CycleEtForfaitForm() {
    const { isAuthenticated } = useAuth();
    const { setCycle, setForfait, goToStep } = useReservation();

    const { marques, typesCycles, isLoading: refLoading } = useReferentiel();
    const {
        forfaits,
        isLoading: forfaitsLoading,
        error: forfaitsError,
    } = useForfaits();
    const { cycles, isLoading: cyclesLoading } =
        useUserCyclesForReservation(isAuthenticated);

    const [selectedCycle, setSelectedCycle] = useState<CycleBooking | null>(
        null,
    );
    const [selectedForfait, setSelectedForfait] = useState<ForfaitInfo | null>(
        null,
    );

    // On attend aussi les cycles si l'utilisateur est connecté
    const isLoading =
        refLoading || forfaitsLoading || (isAuthenticated && cyclesLoading);
    const canSubmit = !!selectedCycle && !!selectedForfait;

    const handleSubmit = () => {
        if (!canSubmit) return;
        setCycle(selectedCycle);
        setForfait(selectedForfait);
        goToStep('creneau');
    };

    if (isLoading) {
        return <p className={styles.loadingText}>Chargement...</p>;
    }

    // Le <Form> est en « display: contents » : il garde la soumission (bouton
    // submit, touche Entrée) sans créer de boîte, pour que la card de
    // l'étape remplisse la hauteur (voir EtapeTunnel).
    return (
        <Form className={styles.form} onSubmit={handleSubmit}>
            <EtapeTunnel
                titre="Votre vélo et votre prestation"
                actions={
                    <CTAButton type="submit" disabled={!canSubmit}>
                        Choisir un créneau
                    </CTAButton>
                }
                onRetour={() => goToStep('adresse')}
            >
                <CycleSelector
                    typesCycles={typesCycles}
                    marques={marques}
                    userCycles={isAuthenticated ? cycles : undefined}
                    onChange={setSelectedCycle}
                />

                <div className={styles.forfaitSection}>
                    <span className={styles.forfaitLabel}>
                        Choisissez votre forfait
                    </span>
                    {forfaitsError ? (
                        <p className={styles.errorText}>{forfaitsError}</p>
                    ) : (
                        <ForfaitSelector
                            forfaits={forfaits}
                            onChange={setSelectedForfait}
                        />
                    )}
                </div>
            </EtapeTunnel>
        </Form>
    );
}
