import { useEffect, useRef } from 'react';
import { importLibrary } from '../../../../../shared/utils/googleMaps';
import styles from './CarteAdresse.module.scss';

interface CarteAdresseProps {
    latitude: number;
    longitude: number;
    libelle: string; // adresse en clair, pour le lecteur d'écran
}

/**
 * Carte de l'adresse de l'intervention, sur la fiche (RG10) : un repère sur
 * l'adresse, carte figée (même principe que ZoneMiniature).
 *
 * Google Maps vit hors de React : l'effet ne fait que se synchroniser avec
 * lui (créer la carte, placer le repère), sans aucun setState.
 */
export function CarteAdresse({
    latitude,
    longitude,
    libelle,
}: CarteAdresseProps) {
    const conteneurRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let annule = false;
        void (async () => {
            const { Map } = await importLibrary('maps');
            if (annule || !conteneurRef.current) return;
            const position = { lat: latitude, lng: longitude };
            const carte = new Map(conteneurRef.current, {
                center: position,
                zoom: 15,
                disableDefaultUI: true,
                gestureHandling: 'none',
                keyboardShortcuts: false,
                clickableIcons: false,
            });
            // Repère classique : ne demande pas d'identifiant de carte
            new google.maps.Marker({ position, map: carte });
        })();
        return () => {
            annule = true;
        };
    }, [latitude, longitude]);

    return (
        <div
            ref={conteneurRef}
            className={styles.carte}
            role="img"
            aria-label={`Carte : ${libelle}`}
        />
    );
}
