import type { JourActivite } from '../../../types/dashboard.types';
import { jourEnClair, SERIES } from './dessinHistogramme';
import styles from './HistogrammeMois.module.scss';

interface InfobulleJourProps {
    jour: JourActivite;
    gauche: number; // position du centre, en % de la largeur du dessin
}

/**
 * Infobulle d'un jour de l'histogramme du mois, au survol ou au clavier :
 * le jour en clair, puis, par statut, la valeur d'abord et le statut
 * ensuite, avec une clé en trait de sa couleur. Placée au-dessus du dessin
 * de HistogrammeMois, dans son cadre en position relative.
 */
export function InfobulleJour({ jour, gauche }: InfobulleJourProps) {
    return (
        <div className={styles.infobulle} style={{ left: `${gauche}%` }}>
            <span className={styles.infobulleJour}>
                {jourEnClair(jour.jour)}
            </span>
            {SERIES.map((s) => (
                <span key={s.cle} className={styles.infobulleLigne}>
                    <span className={`${styles.trait} ${s.classe}`} />
                    <span className={styles.valeur}>{jour[s.cle]}</span>
                    {s.libelle}
                </span>
            ))}
        </div>
    );
}
