import { useState, type KeyboardEvent } from 'react';
import type { JourActivite } from '../../../types/dashboard.types';
import { jourAParis } from '../../../utils/jourCalendrier';
import { BatonJour } from './BatonJour';
import { InfobulleJour } from './InfobulleJour';
import { RepereAujourdhui } from './RepereAujourdhui';
import { TableauHistogramme } from './TableauHistogramme';
import {
    echelle,
    HAUTEUR,
    JOURS_ETIQUETES,
    LARGEUR,
    MARGE,
    SERIES,
    ZONE_L,
} from './dessinHistogramme';
import styles from './HistogrammeMois.module.scss';

interface HistogrammeMoisProps {
    jours: JourActivite[]; // du 1er au dernier jour du mois (API)
}

/**
 * Histogramme des interventions du mois, un bâton par jour, empilé par
 * statut (RG16). SVG écrit à la main, sans bibliothèque (choix de Yannick du
 * 16/12/2026). Non cliquable (RG17).
 *
 * Les valeurs restent lisibles sans la couleur : infobulle au survol et au
 * clavier (flèches gauche et droite, une seule tabulation pour tout le
 * graphique), et tableau réservé aux lecteurs d'écran.
 */
export function HistogrammeMois({ jours }: HistogrammeMoisProps) {
    // Jour dont l'infobulle est ouverte ; null = aucune
    const [survol, setSurvol] = useState<number | null>(null);
    // Aujourd'hui, en jour de Paris (le fuseau d'exploitation), lu une fois
    // au montage, en même temps que les données (RG11). -1 : hors du mois
    const [aujourdhui] = useState(() => jourAParis(new Date().toISOString()));
    const iAujourdhui = jours.findIndex((j) => j.jour === aujourdhui);

    const { graduations, y } = echelle(jours);
    const colonne = ZONE_L / jours.length; // largeur d'un jour

    // Clavier : les flèches passent d'un jour à l'autre
    const auClavier = (e: KeyboardEvent<SVGSVGElement>) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const sens = e.key === 'ArrowRight' ? 1 : -1;
        setSurvol((s) =>
            Math.min(jours.length - 1, Math.max(0, (s ?? -sens) + sens)),
        );
    };

    const ouvert = survol !== null ? jours[survol] : null;

    return (
        <div className={styles.histogramme}>
            {/* Légende : un rectangle par statut, comme les bâtons */}
            <ul className={styles.legende}>
                {SERIES.map((s) => (
                    <li key={s.cle} className={styles.legendeItem}>
                        <span className={`${styles.pastille} ${s.classe}`} />
                        {s.libelle}
                    </li>
                ))}
            </ul>

            <div className={styles.cadre}>
                <svg
                    viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`}
                    className={styles.svg}
                    role="img"
                    aria-label="Interventions par jour du mois : le détail est dans le tableau qui suit"
                    tabIndex={0}
                    onKeyDown={auClavier}
                    onFocus={() => setSurvol((s) => s ?? 0)}
                    onBlur={() => setSurvol(null)}
                    onMouseLeave={() => setSurvol(null)}
                >
                    {/* Grille : traits fins, en retrait */}
                    {graduations.map((g) => (
                        <g key={g}>
                            <line
                                x1={MARGE.gauche}
                                x2={LARGEUR - MARGE.droite}
                                y1={y(g)}
                                y2={y(g)}
                                className={styles.grille}
                            />
                            <text
                                x={MARGE.gauche - 8}
                                y={y(g)}
                                className={styles.graduation}
                            >
                                {g}
                            </text>
                        </g>
                    ))}

                    {iAujourdhui >= 0 && (
                        <RepereAujourdhui
                            x={MARGE.gauche + (iAujourdhui + 0.5) * colonne}
                        />
                    )}

                    {jours.map((j, i) => (
                        <BatonJour
                            key={j.jour}
                            jour={j}
                            x={MARGE.gauche + i * colonne}
                            colonne={colonne}
                            y={y}
                            etiquete={
                                JOURS_ETIQUETES.has(Number(j.jour.slice(8))) ||
                                i === jours.length - 1 ||
                                i === iAujourdhui
                            }
                            actif={survol === i}
                            onSurvol={() => setSurvol(i)}
                        />
                    ))}
                </svg>

                {/* Infobulle du jour survolé, centrée sur sa colonne */}
                {ouvert && survol !== null && (
                    <InfobulleJour
                        jour={ouvert}
                        gauche={
                            ((MARGE.gauche + (survol + 0.5) * colonne) /
                                LARGEUR) *
                            100
                        }
                    />
                )}
            </div>

            {/* Les mêmes valeurs, pour les lecteurs d'écran */}
            <TableauHistogramme jours={jours} aujourdhui={aujourdhui} />
        </div>
    );
}
