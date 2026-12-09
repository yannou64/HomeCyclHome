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
 */
export function EspaceTechnicien({ children }: EspaceTechnicienProps) {
    return (
        <>
            <TechnicienHeader />
            <main className={styles.contenu}>{children}</main>
        </>
    );
}
