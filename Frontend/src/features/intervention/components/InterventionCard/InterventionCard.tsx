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
}

/**
 * Une intervention dans « Mes interventions » (US-01) : date, plage arrondie
 * et statut (CA05), forfait et prix figé, prénom du technicien (CA07),
 * libellé du vélo (CA06), adresse. « À reconfirmer » (CA08) sur un fond
 * d'avertissement (CA13), avec « Nous allons vous contacter » sous l'horaire
 * (CA14).
 */
export function InterventionCard({
    intervention,
    onOpenDetail,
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
                    {/* CA14 (RG4) : texte sous l'horaire, hors de la
                        pastille, pour qu'elle tienne sur une ligne */}
                    {aReconfirmer && (
                        <span className={styles.aContacter}>
                            Nous allons vous contacter
                        </span>
                    )}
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
                <button className={styles.detailLink} onClick={onOpenDetail}>
                    Voir le détail →
                </button>
            </div>
        </div>
    );
}
