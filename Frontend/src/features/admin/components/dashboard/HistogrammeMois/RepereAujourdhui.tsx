import { LARGEUR, MARGE, ZONE_H } from './dessinHistogramme';
import styles from './HistogrammeMois.module.scss';

interface RepereAujourdhuiProps {
    x: number; // centre de la colonne d'aujourd'hui (unités du viewBox)
}

// Demi-largeur approximative du libellé « Aujourd'hui » (11 px) : de quoi le
// garder entier dans le dessin, même le 1er ou le dernier jour du mois
const DEMI_LIBELLE = 32;

/**
 * Repère du jour d'aujourd'hui sur l'histogramme du mois : un trait fin en
 * pointillé sur toute la hauteur de sa colonne, « Aujourd'hui » écrit
 * au-dessus (RG16). Le jour vient du serveur. Rendu dans le <svg> de
 * HistogrammeMois, avant les bâtons : le bâton du jour reste par-dessus.
 */
export function RepereAujourdhui({ x }: RepereAujourdhuiProps) {
    // Le trait reste sur le jour ; seul le libellé se décale près des bords
    const xLibelle = Math.min(
        Math.max(x, MARGE.gauche + DEMI_LIBELLE),
        LARGEUR - MARGE.droite - DEMI_LIBELLE,
    );

    return (
        <g>
            <line
                x1={x}
                x2={x}
                y1={MARGE.haut}
                y2={MARGE.haut + ZONE_H}
                className={styles.aujourdhui}
            />
            <text
                x={xLibelle}
                y={MARGE.haut - 8}
                className={styles.libelleAujourdhui}
            >
                Aujourd'hui
            </text>
        </g>
    );
}
