import type { InterventionClient } from '../../types/clientIntervention.types';
import {
    STATUT_LABELS,
    formatAdresse,
    formatDate,
    formatPlage,
    formatPrix,
} from '../../utils/formatIntervention';
import styles from './InterventionCard.module.scss';

interface InterventionCardProps {
    intervention: InterventionClient;
    onOpenDetail: () => void;
    onCancel?: () => void;
}

/**
 * Une intervention dans « Mes interventions » (US-01) : date, plage arrondie
 * et statut (CA05), forfait et prix figé, prénom du technicien (CA07),
 * libellé du vélo (CA06), adresse. « À reconfirmer » sur un fond
 * d'avertissement (CA08).
 */
export function InterventionCard({
    intervention,
    onOpenDetail,
    onCancel,
}: InterventionCardProps) {
    const i = intervention;
    const aReconfirmer = i.statut === 'AReconfirmer';

    return (
        <div
            className={`${styles.card} ${aReconfirmer ? styles.cardAReconfirmer : ''}`}
        >
            <div className={styles.header}>
                <div className={styles.dateBlock}>
                    <span className={styles.date}>{formatDate(i.debut)}</span>
                    <span className={styles.time}>{formatPlage(i)}</span>
                </div>
                <span
                    className={`${styles.badge} ${styles[`badge${i.statut}`]}`}
                >
                    {STATUT_LABELS[i.statut]}
                </span>
            </div>

            <div className={styles.body}>
                <div className={styles.row}>
                    <span className={styles.label}>Forfait</span>
                    <span className={styles.value}>
                        {i.forfait} · {formatPrix(i.prix)}
                    </span>
                </div>
                <div className={styles.row}>
                    <span className={styles.label}>Technicien</span>
                    <span className={styles.value}>{i.technicienPrenom}</span>
                </div>
                <div className={styles.row}>
                    <span className={styles.label}>Vélo</span>
                    <span className={styles.value}>{i.cycle}</span>
                </div>
                <div className={styles.row}>
                    <span className={styles.label}>Adresse</span>
                    <span className={styles.value}>
                        {formatAdresse(i.adresse)}
                    </span>
                </div>
            </div>

            <div className={styles.footer}>
                {onCancel && (
                    <button className={styles.cancelButton} onClick={onCancel}>
                        Annuler l&apos;intervention
                    </button>
                )}
                <button className={styles.detailLink} onClick={onOpenDetail}>
                    Voir le détail →
                </button>
            </div>
        </div>
    );
}
