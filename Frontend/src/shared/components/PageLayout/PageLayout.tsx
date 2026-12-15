import { Carousel } from '../Carousel/Carousel';
import { HeroBrand } from '../HeroBrand/HeroBrand';
import styles from './PageLayout.module.scss';

// Images de fond — mobile et desktop
import fondEcranLyonMobile from '../../../assets/images/FondEcranLyonMobile.webp';
import fondEcranLyonDesktop from '../../../assets/images/FondEcranLyonDesktop.webp';
import reparationVeloMobile from '../../../assets/images/ReparationVeloMobile.webp';
import reparationVeloMobile2 from '../../../assets/images/ReparationVeloMobile2.webp';
import avis1 from '../../../assets/images/Avis1.webp';
import avis2 from '../../../assets/images/Avis2.webp';

// Images passées au carousel — à enrichir quand de nouvelles photos seront disponibles
const CAROUSEL_IMAGES = [
    reparationVeloMobile,
    avis1,
    reparationVeloMobile2,
    avis2,
];

interface PageLayoutProps {
    children: React.ReactNode;
    leftContent?: React.ReactNode;
    compact?: boolean;
    /**
     * Avertissement en tête du contenu. Sur mobile, quand il s'affiche, il
     * prend la place du logo (leftContent) pour que l'accueil tienne dans la
     * hauteur de l'écran ; sur desktop, il se place au-dessus du contenu.
     */
    avertissement?: React.ReactNode;
}

export function PageLayout({
    children,
    leftContent,
    compact = true,
    avertissement,
}: PageLayoutProps) {
    return (
        <div
            className={`${styles.pageLayout} ${compact ? styles.compact : ''}`}
        >
            {/* ── Section HAUTE ─────────────────────────────────────────────
                Mobile  : image Lyon + dégradé vers le vert menthe (bas)
                Desktop : image Lyon pleine hauteur (colonne gauche) + logo centré
            ─────────────────────────────────────────────────────────────── */}
            <div
                className={styles.topSection}
                style={
                    {
                        '--bg-mobile': `url(${fondEcranLyonMobile})`,
                        '--bg-desktop': `url(${fondEcranLyonDesktop})`,
                    } as React.CSSProperties
                }
            >
                <div className={styles.leftOverlay}>
                    <HeroBrand />
                </div>
            </div>

            {/* ── Section CENTRALE ──────────────────────────────────────────
                Contenu de la page (enfants)
                flex: 1 → remplit l'espace vertical disponible
            ─────────────────────────────────────────────────────────────── */}
            <main className={styles.contentSection}>
                {leftContent && (
                    <div className={styles.mobileHero}>{leftContent}</div>
                )}
                {/* Le composant d'avertissement peut ne rien afficher (il
                    décide lui-même) : le SCSS masque alors ce conteneur vide
                    (:empty) et ne cache le logo que s'il a un contenu (:has) */}
                {avertissement && (
                    <div className={styles.avertissement}>{avertissement}</div>
                )}
                {children}
            </main>

            {/* ── Section BASSE ─────────────────────────────────────────────
                Mobile  : dégradé vert menthe → transparent + carousel
                Desktop : carousel (colonne droite, ligne basse)
            ─────────────────────────────────────────────────────────────── */}
            <div className={styles.bottomSection}>
                <Carousel images={CAROUSEL_IMAGES} speed={30} />
            </div>
        </div>
    );
}
