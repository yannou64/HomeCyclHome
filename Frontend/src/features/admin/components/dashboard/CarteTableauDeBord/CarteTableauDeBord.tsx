import type { ReactNode } from 'react';
import styles from './CarteTableauDeBord.module.scss';

interface CarteTableauDeBordProps {
    titre: string;
    chiffre?: ReactNode; // absent pour une zone de la couverture
    sousTexte?: ReactNode; // facultatif (RG18)
    icone?: ReactNode; // icône Lucide, ou pastille de couleur d'une zone
    // Présent : la card est un bouton, qui se signale au survol. Absent :
    // rien n'indique un clic et un clic n'ouvre rien (RG17, CA15).
    onClick?: () => void;
    // Une zone de la couverture qui s'épuise, à l'intérieur de son alerte
    // (RG5) : plus petite, jamais cliquable seule
    petite?: boolean;
    pleineLargeur?: boolean; // occupe toute la ligne de sa grille
    // Sous le chiffre : les zones de la couverture, ou l'histogramme du mois
    children?: ReactNode;
}

/**
 * Card du tableau de bord : toutes ont la même forme, un titre, un chiffre et
 * un sous-texte facultatif (RG18 de « Consulter les alertes du tableau de
 * bord 2.0 »).
 *
 * L'en-tête, le chiffre et le sous-texte sont en <span> (affichés en bloc
 * par le style) : une card cliquable est un <button>, qui ne peut contenir que
 * du contenu « en ligne ». Une petite card, placée dans l'alerte cliquable de
 * la couverture, est elle-même un <span> pour la même raison. Le contenu
 * d'une card qui n'est ni l'un ni l'autre est un <div>, qui peut recevoir un
 * graphique et son tableau.
 */
export function CarteTableauDeBord({
    titre,
    chiffre,
    sousTexte,
    icone,
    onClick,
    petite = false,
    pleineLargeur = false,
    children,
}: CarteTableauDeBordProps) {
    const classes = [
        styles.carte,
        petite ? styles.petite : '',
        pleineLargeur ? styles.pleineLargeur : '',
        onClick ? styles.cliquable : '',
    ].join(' ');

    const Contenu = onClick || petite ? 'span' : 'div';

    const contenu = (
        <>
            <span className={styles.entete}>
                {icone && (
                    <span className={styles.icone} aria-hidden>
                        {icone}
                    </span>
                )}
                <span className={styles.titre}>{titre}</span>
            </span>
            {chiffre !== undefined && (
                <span className={styles.chiffre}>{chiffre}</span>
            )}
            {sousTexte && <span className={styles.sousTexte}>{sousTexte}</span>}
            {children && (
                <Contenu className={styles.contenu}>{children}</Contenu>
            )}
        </>
    );

    if (onClick) {
        return (
            <button type="button" className={classes} onClick={onClick}>
                {contenu}
            </button>
        );
    }
    return petite ? (
        <span className={classes}>{contenu}</span>
    ) : (
        <div className={classes}>{contenu}</div>
    );
}
