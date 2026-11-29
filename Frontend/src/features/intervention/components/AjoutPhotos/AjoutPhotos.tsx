import { useRef } from 'react';
import { useAjouterPhotos } from '../../hooks/useAjouterPhotos';
import {
    FORMATS_PHOTOS,
    MAX_PHOTOS,
} from '../../../../shared/utils/limitesPhotos';
import styles from './AjoutPhotos.module.scss';

interface AjoutPhotosProps {
    interventionId: string;
    nbPhotos: number; // photos déjà jointes
    onAjoutees: () => void; // le détail se recharge
}

/**
 * « + Ajouter des photos (encore N) » sous les vignettes du détail (US-02) :
 * le choix des fichiers déclenche l'envoi aussitôt. Rendu seulement pour une
 * intervention Planifiée, et tant que la limite de 5 n'est pas atteinte.
 */
export function AjoutPhotos({
    interventionId,
    nbPhotos,
    onAjoutees,
}: AjoutPhotosProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const { ajouter, isLoading, error } = useAjouterPhotos(interventionId);
    const reste = MAX_PHOTOS - nbPhotos;

    const choisir = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const fichiers = Array.from(e.target.files ?? []);
        e.target.value = ''; // le même fichier pourra être rechoisi
        if (fichiers.length === 0) return;
        if (await ajouter(fichiers, reste)) onAjoutees();
    };

    if (reste <= 0) return null;

    return (
        <div className={styles.ajout}>
            <button
                type="button"
                className={styles.bouton}
                onClick={() => inputRef.current?.click()}
                disabled={isLoading}
            >
                {isLoading
                    ? 'Envoi en cours…'
                    : `+ Ajouter des photos (encore ${reste})`}
            </button>
            <input
                ref={inputRef}
                type="file"
                accept={FORMATS_PHOTOS.join(',')}
                multiple
                className={styles.input}
                onChange={(e) => void choisir(e)}
                tabIndex={-1}
                aria-hidden="true"
            />
            {error && <p className={styles.error}>{error}</p>}
        </div>
    );
}
