import { useRef } from 'react';
import { decalerJour } from '../../utils/horaires';
import styles from './BarreJour.module.scss';

interface BarreJourProps {
    jour: string; // AAAA-MM-JJ affiché
    min: string; // premier jour permis (lendemain, fourni par le serveur)
    max: string; // dernier jour permis (30ᵉ jour, fourni par le serveur)
    onChange: (jour: string) => void;
}

// « 02/06/2026 » et « mardi » ; midi évite tout glissement de jour
function dateAffichee(jour: string): string {
    return new Date(`${jour}T12:00:00`).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

function nomDuJour(jour: string): string {
    return new Date(`${jour}T12:00:00`).toLocaleDateString('fr-FR', {
        weekday: 'long',
    });
}

/**
 * Navigation jour par jour du calendrier (mobile d'abord : un jour à la fois).
 * Bloquée avant le lendemain et après le 30ᵉ jour (CA04) : les bornes viennent
 * du serveur, la barre ne calcule aucune date limite elle-même.
 */
export function BarreJour({ jour, min, max, onChange }: BarreJourProps) {
    const dateInputRef = useRef<HTMLInputElement>(null);

    // Ouvre le sélecteur de date natif du navigateur
    const ouvrirSelecteur = () => {
        const input = dateInputRef.current as
            (HTMLInputElement & { showPicker?: () => void }) | null;
        if (!input) return;
        if (typeof input.showPicker === 'function') input.showPicker();
        else input.focus();
    };

    // Le sélecteur natif respecte min/max, mais une saisie clavier peut en
    // sortir : on ignore toute date hors de la période
    const choisirDate = (e: React.ChangeEvent<HTMLInputElement>) => {
        const valeur = e.target.value;
        if (valeur && valeur >= min && valeur <= max) onChange(valeur);
    };

    return (
        <div className={styles.barre}>
            <button
                className={styles.navButton}
                onClick={() => onChange(decalerJour(jour, -1))}
                disabled={jour <= min}
                aria-label="Jour précédent"
            >
                ‹
            </button>

            {/* Bouton central : date + jour, ouvre le sélecteur au clic */}
            <button className={styles.dateTrigger} onClick={ouvrirSelecteur}>
                <span className={styles.dateText}>{dateAffichee(jour)}</span>
                <span className={styles.dateSeparator}> · </span>
                <span className={styles.dayName}>{nomDuJour(jour)}</span>
            </button>

            {/* Input caché, piloté par ouvrirSelecteur et choisirDate */}
            <input
                ref={dateInputRef}
                type="date"
                className={styles.hiddenDateInput}
                value={jour}
                min={min}
                max={max}
                onChange={choisirDate}
                tabIndex={-1}
                aria-hidden="true"
            />

            <button
                className={styles.navButton}
                onClick={() => onChange(decalerJour(jour, 1))}
                disabled={jour >= max}
                aria-label="Jour suivant"
            >
                ›
            </button>
        </div>
    );
}
