import styles from './LogoMaison.module.scss';

/**
 * La maison et son vélo, dans le style de l'illustration de l'accueil
 * (choix de Yannick du 16/12/2026). Dessinée dans une boîte de 120 × 96 :
 * les coordonnées et les épaisseurs de trait sont en unités de cette boîte,
 * le SVG qui l'affiche la met à l'échelle.
 *
 * Seulement les tracés, dans un <g> : le grand logo (HeroBrand) l'insère dans
 * son étiquette, LogoMaison (plus bas) l'affiche seule. Les couleurs sont
 * dans le SCSS (classes .trait, .detail, .velo), pas dans le dessin.
 *
 * epaisseur : facteur appliqué à toutes les épaisseurs de trait (1 = le
 * dessin d'origine ; plus petit = plus fin).
 */
export function MaisonVelo({ epaisseur = 1 }: { epaisseur?: number }) {
    // Épaisseur d'un trait, en unités de la boîte, après le facteur
    const e = (largeur: number) => largeur * epaisseur;
    return (
        <g className={styles.maison}>
            {/* Cheminée, toit, murs */}
            <path
                className={styles.trait}
                d="M84 26 V13 H95 V34"
                strokeWidth={e(6)}
            />
            <path
                className={styles.trait}
                d="M6 49 L60 8 L114 49"
                strokeWidth={e(7)}
            />
            <path
                className={styles.trait}
                d="M18 40 V88 M102 40 V88"
                strokeWidth={e(6)}
            />
            {/* Lucarne et sol, d'un trait plus clair */}
            <circle
                className={styles.detail}
                cx={60}
                cy={28}
                r={6}
                strokeWidth={e(3)}
            />
            <path className={styles.detail} d="M4 88 H116" strokeWidth={e(4)} />
            {/* Vélo : les deux roues, le cadre (deux triangles), puis la
                fourche, le guidon et la selle */}
            <circle
                className={styles.trait}
                cx={40}
                cy={73}
                r={13}
                strokeWidth={e(5)}
            />
            <circle
                className={styles.trait}
                cx={80}
                cy={73}
                r={13}
                strokeWidth={e(5)}
            />
            <path
                className={styles.velo}
                d="M40 73 H58 L52 53 Z M52 53 H74 L58 73"
                strokeWidth={e(5)}
            />
            <path
                className={styles.trait}
                d="M74 53 L80 73 M74 53 L72 45 H79 M52 53 L51 47 M46 47 H56"
                strokeWidth={e(4)}
            />
        </g>
    );
}

interface LogoMaisonProps {
    /** Tout en blanc, pour le fond orange des en-têtes */
    blanc?: boolean;
    /**
     * Nom lu par les lecteurs d'écran. Sans titre, le dessin est ignoré
     * (aria-hidden) : à réserver au cas où le lien qui l'entoure porte déjà
     * son propre nom (aria-label).
     */
    titre?: string;
    className?: string;
}

/** La maison seule : le petit logo des en-têtes */
export function LogoMaison({
    blanc = false,
    titre,
    className = '',
}: LogoMaisonProps) {
    return (
        <svg
            viewBox="0 0 120 96"
            className={`${blanc ? styles.blanc : ''} ${className}`}
            role={titre ? 'img' : undefined}
            aria-label={titre}
            aria-hidden={titre ? undefined : true}
            focusable="false"
        >
            {/* Maison blanche des en-têtes : traits plus fins, pour rester
                légère en petit (choix de Yannick du 16/12/2026) */}
            <MaisonVelo epaisseur={blanc ? 0.7 : 1} />
        </svg>
    );
}
