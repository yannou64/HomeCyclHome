import type { ReactNode } from 'react';
import { TechnicienHeader } from '../TechnicienHeader/TechnicienHeader';
import styles from './EspaceTechnicien.module.scss';

interface EspaceTechnicienProps {
    children: ReactNode;
}

/**
 * Cadre commun des écrans du technicien : son en-tête et une colonne étroite,
 * mobile d'abord (le technicien est sur la route). Sans le carrousel ni le
 * pied de page du site client : l'espace reste minimaliste.
 *
 * L'ensemble (en-tête + contenu) tient exactement la hauteur de l'écran :
 * c'est ce qui permet à un écran d'ancrer ses boutons en bas (règle
 * « Boutons d'un écran mobile », mixin actions-ecran).
 */
export function EspaceTechnicien({ children }: EspaceTechnicienProps) {
    return (
        <div className={styles.espace}>
            <TechnicienHeader />
            <main className={styles.contenu}>{children}</main>
        </div>
    );
}
