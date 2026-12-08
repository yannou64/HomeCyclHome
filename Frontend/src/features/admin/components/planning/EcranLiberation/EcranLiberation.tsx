import { useCalendrierTechnicien } from '../../../hooks/useCalendrierTechnicien';
import type { TechnicienNomme } from '../../../types/planning.types';
import { LiberationForm } from '../LiberationForm/LiberationForm';
import styles from './EcranLiberation.module.scss';

interface EcranLiberationProps {
    technicien: TechnicienNomme;
    onRetour: () => void;
}

/**
 * Charge la date du jour à Paris (route du calendrier du technicien, sans
 * mois : celui du jour), puis rend le formulaire de libération, qui
 * préremplit ses dates avec elle (CA04, écart du 08/12/2026).
 */
export function EcranLiberation({
    technicien,
    onRetour,
}: EcranLiberationProps) {
    const { calendrier, error } = useCalendrierTechnicien(technicien.id);

    if (calendrier) {
        return (
            <LiberationForm
                technicien={technicien}
                aujourdHui={calendrier.aujourdHui}
                onRetour={onRetour}
            />
        );
    }

    // Chargement ou échec (technicien introuvable…) : la carte, son retour
    // et l'état
    return (
        <div className={styles.wrapper}>
            <button type="button" className={styles.retour} onClick={onRetour}>
                ← Retour
            </button>
            {error ? (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            ) : (
                <p className={styles.info}>Chargement…</p>
            )}
        </div>
    );
}
