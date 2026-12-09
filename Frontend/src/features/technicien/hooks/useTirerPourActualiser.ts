import { useEffect, useRef, useState } from 'react';

// Distance à tirer (en px) au-delà de laquelle relâcher déclenche l'actualisation
const SEUIL_PX = 70;
// Le doigt tire plus loin que l'indicateur ne descend : effet de résistance
const RESISTANCE = 0.5;

/**
 * « Tirer pour actualiser » (RG14), sans bibliothèque.
 *
 * Principe : quand la page est tout en haut (scrollY = 0), un glissement du
 * doigt vers le bas est mesuré entre `touchstart` et `touchmove`. Au
 * `touchend`, si la distance dépasse le seuil, `onActualiser` est appelé.
 *
 * Les écouteurs sont posés sur `window` dans un effet : c'est une
 * synchronisation avec l'extérieur (le DOM), le cas d'usage d'un effet. Les
 * setState ont lieu dans les gestionnaires d'événement, jamais dans le corps
 * de l'effet (règle react-hooks/set-state-in-effect).
 *
 * Renvoie `distance` (px, pour placer l'indicateur) et `pret` (le seuil est
 * franchi : relâcher actualisera).
 */
export function useTirerPourActualiser(onActualiser: () => void) {
    const [distance, setDistance] = useState(0);
    // Position de départ du doigt ; null = aucun geste de tirage en cours.
    // Une ref, pas un état : la changer ne doit pas redessiner l'écran.
    const departY = useRef<number | null>(null);
    // Copie de la distance lisible au touchend. On ne décide pas dans un
    // « updater » de setState : React peut l'appeler deux fois (StrictMode),
    // l'actualisation partirait deux fois.
    const distanceCourante = useRef(0);
    // Toujours la dernière version du callback, sans reposer les écouteurs
    const actualiser = useRef(onActualiser);
    useEffect(() => {
        actualiser.current = onActualiser;
    }, [onActualiser]);

    useEffect(() => {
        function debut(e: TouchEvent) {
            // On ne tire que depuis le haut de la page : sinon c'est un
            // simple défilement
            departY.current =
                window.scrollY === 0 ? e.touches[0].clientY : null;
        }
        function mouvement(e: TouchEvent) {
            if (departY.current === null) return;
            const tire = e.touches[0].clientY - departY.current;
            // Vers le haut : ce n'est pas un tirage, on laisse défiler
            distanceCourante.current = tire > 0 ? tire * RESISTANCE : 0;
            setDistance(distanceCourante.current);
        }
        function fin() {
            if (departY.current === null) return;
            departY.current = null;
            if (distanceCourante.current >= SEUIL_PX) actualiser.current();
            distanceCourante.current = 0;
            setDistance(0);
        }
        // passive : le navigateur sait qu'on n'empêche pas le défilement,
        // il reste fluide
        window.addEventListener('touchstart', debut, { passive: true });
        window.addEventListener('touchmove', mouvement, { passive: true });
        window.addEventListener('touchend', fin);
        window.addEventListener('touchcancel', fin);
        return () => {
            window.removeEventListener('touchstart', debut);
            window.removeEventListener('touchmove', mouvement);
            window.removeEventListener('touchend', fin);
            window.removeEventListener('touchcancel', fin);
        };
    }, []);

    return { distance, pret: distance >= SEUIL_PX };
}
