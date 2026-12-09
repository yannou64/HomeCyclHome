import { useEffect, useState } from 'react';
import type { FicheInterventionTechnicien } from '../../types/technicienIntervention.types';
import styles from './PhotosClient.module.scss';

interface PhotosClientProps {
    photos: FicheInterventionTechnicien['photosClient'];
}

/**
 * Photos jointes par le client (RG10), en vignettes ; une photo touchée
 * s'ouvre en plein écran (RG11). Toucher l'image, le bouton « Fermer » ou la
 * touche Échap la referme.
 */
export function PhotosClient({ photos }: PhotosClientProps) {
    // URL de la photo affichée en plein écran ; null = aucune
    const [pleinEcran, setPleinEcran] = useState<string | null>(null);

    // Échap ferme le plein écran : un écouteur du clavier, posé seulement
    // quand une photo est ouverte (synchronisation avec le DOM)
    useEffect(() => {
        if (!pleinEcran) return;
        const surTouche = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setPleinEcran(null);
        };
        window.addEventListener('keydown', surTouche);
        return () => window.removeEventListener('keydown', surTouche);
    }, [pleinEcran]);

    return (
        <>
            <ul className={styles.vignettes}>
                {photos.map((p, i) => (
                    <li key={p.id}>
                        <button
                            type="button"
                            className={styles.vignette}
                            onClick={() => setPleinEcran(p.url)}
                            aria-label={`Afficher la photo ${i + 1} en plein écran`}
                        >
                            <img src={p.url} alt="" loading="lazy" />
                        </button>
                    </li>
                ))}
            </ul>

            {pleinEcran && (
                <div
                    className={styles.pleinEcran}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Photo du client"
                    onClick={() => setPleinEcran(null)}
                >
                    <button
                        type="button"
                        className={styles.fermer}
                        onClick={() => setPleinEcran(null)}
                        autoFocus
                    >
                        Fermer
                    </button>
                    <img src={pleinEcran} alt="Photo jointe par le client" />
                </div>
            )}
        </>
    );
}
