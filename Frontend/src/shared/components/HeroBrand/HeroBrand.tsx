import { MaisonVelo } from '../LogoMaison/LogoMaison';
import styles from './HeroBrand.module.scss';

/**
 * Grand logo : l'étiquette (choix de Yannick du 16/12/2026), la maison
 * au-dessus du nom. Dessinée dans une boîte de 560 × 280 (2 pour 1), mise à
 * la largeur voulue par le SCSS.
 *
 * SVG écrit dans la page, et non fichier image : son texte utilise ainsi la
 * police Nunito du site (un SVG affiché par <img> ne voit pas les polices de
 * la page). role="img" + aria-label : lu comme une seule image, nommée.
 */
export function HeroBrand() {
    return (
        <div className={styles.heroBrand}>
            <svg
                viewBox="0 0 560 280"
                className={styles.logo}
                role="img"
                aria-label="HomeCycl'Home — Réparation & Entretien à Domicile"
            >
                {/* L'étiquette : rectangle aux coins arrondis */}
                <rect
                    className={styles.cadre}
                    x={3}
                    y={3}
                    width={554}
                    height={274}
                    rx={28}
                    strokeWidth={3}
                />
                {/* La maison (boîte de 120 × 96), agrandie et centrée */}
                <g transform="translate(217 30) scale(1.05)">
                    <MaisonVelo />
                </g>
                <text
                    className={styles.nom}
                    x={280}
                    y={196}
                    fontSize={52}
                    textAnchor="middle"
                >
                    HomeCycl’Home
                </text>
                {/* Accroche encadrée de deux filets */}
                <path
                    className={styles.filet}
                    d="M66 228 H116 M444 228 H494"
                    strokeWidth={2.5}
                />
                <text
                    className={styles.accroche}
                    x={280}
                    y={234}
                    fontSize={19}
                    textAnchor="middle"
                >
                    Réparation &amp; Entretien à Domicile
                </text>
            </svg>
        </div>
    );
}
