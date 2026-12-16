import type { JourActivite } from '../../../types/dashboard.types';
import {
    cheminArrondiHaut,
    HAUTEUR,
    MARGE,
    segmentsDuJour,
    ZONE_H,
} from './dessinHistogramme';
import styles from './HistogrammeMois.module.scss';

interface BatonJourProps {
    jour: JourActivite;
    x: number; // bord gauche de sa colonne (unités du viewBox)
    colonne: number; // largeur d'une colonne
    y: (valeur: number) => number; // échelle verticale (dessinHistogramme)
    etiquete: boolean; // numéro du jour écrit sous l'axe
    actif: boolean; // son infobulle est ouverte
    onSurvol: () => void;
}

/**
 * Un jour de l'histogramme du mois : ses segments empilés par statut (RG16),
 * une bande de survol et, au besoin, son numéro sous l'axe. Morceau de
 * HistogrammeMois, rendu dans son <svg>.
 */
export function BatonJour({
    jour,
    x,
    colonne,
    y,
    etiquete,
    actif,
    onSurvol,
}: BatonJourProps) {
    const largeurBaton = Math.min(24, colonne * 0.6);
    const xBaton = x + (colonne - largeurBaton) / 2;

    return (
        <g
            className={`${styles.colonne} ${actif ? styles.active : ''}`}
            onMouseEnter={onSurvol}
        >
            {/* Bande de survol : plus large que le bâton, toute la hauteur
                du graphique */}
            <rect
                x={x}
                y={MARGE.haut}
                width={colonne}
                height={ZONE_H}
                className={styles.bande}
            />
            {segmentsDuJour(jour, y, largeurBaton).map((s) =>
                s.arrondi ? (
                    <path
                        key={s.cle}
                        d={cheminArrondiHaut(
                            xBaton,
                            s.y,
                            largeurBaton,
                            s.h,
                            s.r,
                        )}
                        className={s.classe}
                    />
                ) : (
                    <rect
                        key={s.cle}
                        x={xBaton}
                        y={s.y}
                        width={largeurBaton}
                        height={s.h}
                        className={s.classe}
                    />
                ),
            )}
            {etiquete && (
                <text
                    x={x + colonne / 2}
                    y={HAUTEUR - 8}
                    className={styles.jour}
                >
                    {Number(jour.jour.slice(8))}
                </text>
            )}
        </g>
    );
}
