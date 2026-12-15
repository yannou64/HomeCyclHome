import { useId, type ReactNode } from 'react';
import styles from './EtapeTunnel.module.scss';

interface EtapeTunnelProps {
    /** Titre de l'étape : même taille et même place à toutes les étapes */
    titre: string;
    /** Contenu propre à l'étape (sélecteurs, calendrier, récapitulatif…) */
    children?: ReactNode;
    /** Bouton principal (et secondaires éventuels), ancrés en bas de la card */
    actions?: ReactNode;
    /** Étape précédente : affiche le lien « Retour » sous le bouton principal */
    onRetour?: () => void;
}

/**
 * Gabarit commun des étapes d'un tunnel (règle « Étapes d'un tunnel » de
 * Frontend/CLAUDE.md). Une étape ne fournit que son titre, son contenu et ses
 * boutons : la card, le padding, la place du titre et celle des boutons sont
 * décidés ici, une seule fois, pour qu'aucune étape ne puisse diverger.
 *
 * La card occupe la hauteur disponible (flex: 1) et ses boutons sont poussés
 * en bas (margin-top: auto). Pour un formulaire, l'étape est enveloppée dans
 * un <Form> en « display: contents » : le formulaire ne crée pas de boîte, et
 * la card reste un enfant direct de la colonne qui l'étire.
 */
export function EtapeTunnel({
    titre,
    children,
    actions,
    onRetour,
}: EtapeTunnelProps) {
    // Identifiant unique qui relie la section à son titre (accessibilité :
    // un lecteur d'écran annonce « Choisissez votre créneau, région »)
    const titreId = useId();

    return (
        <section className={styles.etape} aria-labelledby={titreId}>
            <h2 id={titreId} className={styles.titre}>
                {titre}
            </h2>

            {children && <div className={styles.contenu}>{children}</div>}

            {(actions || onRetour) && (
                <div className={styles.actions}>
                    {actions}
                    {/* Étape précédente : lien texte sous le bouton principal
                        (règle « Revenir, annuler, étape précédente »).
                        type="button" : dans un formulaire, il ne soumet pas */}
                    {onRetour && (
                        <button
                            type="button"
                            className={styles.retour}
                            onClick={onRetour}
                        >
                            Retour
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}
