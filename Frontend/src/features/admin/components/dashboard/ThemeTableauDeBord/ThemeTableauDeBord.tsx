import { useId, type ReactNode } from 'react';
import styles from './ThemeTableauDeBord.module.scss';

interface ThemeTableauDeBordProps {
    titre: string;
    children?: ReactNode; // son contenu, qui choisit sa disposition
}

/**
 * Un thème du tableau de bord, Activité du mois, Alertes ou Ressources
 * (« Consulter les alertes du tableau de bord 2.0 », RG2, revue par l'écart
 * E13) : un titre, puis son contenu.
 *
 * La <section> est nommée par son titre (aria-labelledby) : un lecteur
 * d'écran l'annonce comme une région et permet de sauter d'un thème à
 * l'autre. useId fournit un identifiant unique, même si le thème est rendu
 * plusieurs fois.
 */
export function ThemeTableauDeBord({
    titre,
    children,
}: ThemeTableauDeBordProps) {
    const idTitre = useId();

    return (
        <section aria-labelledby={idTitre}>
            <h2 id={idTitre} className={styles.titre}>
                {titre}
            </h2>
            {children}
        </section>
    );
}
