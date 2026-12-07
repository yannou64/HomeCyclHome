import { useState } from 'react';
import { useCalendrierTechnicien } from '../../../hooks/useCalendrierTechnicien';
import { CalendrierCouverture } from '../CalendrierCouverture/CalendrierCouverture';
import styles from './CalendrierPlanification.module.scss';

interface CalendrierPlanificationProps {
    technicienId: string;
    // 'AAAA-MM-JJ' : la date de début de la période saisie, mise en évidence.
    // Le mois ouvert au montage est le sien.
    dateDebut: string;
}

/**
 * Planning actuel du technicien, en tête de la colonne de gauche de l'écran
 * de planification, aligné avec la journée type (CA21 de l'US-02 « Définir
 * les blocs, la zone, les jours et la période 2.0 », emplacement choisi par
 * Yannick le 07/12/2026). Lecture seule : le
 * calendrier de sa page, sur le mois de la date de début.
 *
 * « Suivre la date de début » : FullCalendar ne lit son mois de départ
 * qu'au montage. Le parent rend donc ce composant avec
 * `key={mois de la date de début}` : quand ce mois change, React le recrée,
 * et son état `mois` repart du nouveau mois. Entre deux changements, les
 * flèches restent libres de feuilleter les mois.
 */
export function CalendrierPlanification({
    technicienId,
    dateDebut,
}: CalendrierPlanificationProps) {
    // Mois affiché : au départ, celui de la date de début ; puis les flèches
    const [mois, setMois] = useState(dateDebut.slice(0, 7));
    const { calendrier, error } = useCalendrierTechnicien(technicienId, mois);

    if (error) {
        return (
            <p className={styles.error} role="alert">
                {error}
            </p>
        );
    }
    // Premier chargement : rien à montrer encore. Les mois suivants gardent
    // l'ancien calendrier affiché pendant le chargement (useAsyncData)
    if (!calendrier) return <p className={styles.info}>Chargement…</p>;

    return (
        <div className={styles.carte}>
            <CalendrierCouverture
                couverture={calendrier}
                datePivot={dateDebut}
                dateInitiale={dateDebut}
                // FullCalendar annonce aussi le mois de départ : on ne
                // recharge que pour un autre mois
                onMoisChange={(m) => m !== mois && setMois(m)}
                // Lecture seule : un clic sur un jour ne change rien
                onChoisirDate={() => {}}
            />
        </div>
    );
}
