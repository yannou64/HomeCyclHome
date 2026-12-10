import type {
    ActionFiche,
    AdminInterventionDetail,
} from '../../../types/adminIntervention.types';
import {
    libelleStatut,
    statutAffiche,
} from '../../../utils/interventionStatut';
import { formaterJour } from '../../../utils/jourCalendrier';
import { FicheActions } from '../FicheActions/FicheActions';
import styles from './FicheEntete.module.scss';

interface FicheEnteteProps {
    fiche: AdminInterventionDetail;
    jour: string; // jour de Paris de l'intervention (AAAA-MM-JJ)
    actions: ActionFiche[]; // les actions de l'en-tête, hors clôture
    onAction: (action: ActionFiche) => void;
}

// Heure de début à Paris, « 08:30 »
function heureAParis(instant: string): string {
    return new Date(instant).toLocaleTimeString('fr-FR', {
        timeZone: 'Europe/Paris',
        hour: '2-digit',
        minute: '2-digit',
    });
}

// Jour de Paris d'un instant, « 03/11/2026 »
const dateFr = (instant: string) =>
    new Date(instant).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });

/**
 * En-tête de la fiche d'une intervention (US-02 « Consulter la fiche d'une
 * intervention 2.0 », wireframe « intervention 2.0 ») : à gauche le client,
 * le moment de l'intervention et sa date de réservation (RG10, écart W1) ;
 * à droite le statut et les actions permises.
 */
export function FicheEntete({
    fiche,
    jour,
    actions,
    onAction,
}: FicheEnteteProps) {
    const statut = statutAffiche(fiche);

    return (
        <header className={styles.entete}>
            <div>
                <h2 className={styles.titre}>
                    Intervention pour{' '}
                    <span className={styles.client}>
                        {fiche.client.prenom} {fiche.client.nom}
                    </span>
                </h2>
                <p className={styles.quand}>
                    {formaterJour(jour)} à {heureAParis(fiche.dateDebut)} ·{' '}
                    {fiche.dureeMinutes} min
                </p>
                {/* Le jour de la réservation, à Paris (CA21) */}
                <p className={styles.reservation}>
                    Réservée le {dateFr(fiche.dateReservation)}
                </p>
            </div>
            <div className={styles.statut}>
                <span className={`${styles.badge} ${styles[`badge${statut}`]}`}>
                    {libelleStatut(statut)}
                </span>
                <FicheActions actions={actions} onAction={onAction} />
            </div>
        </header>
    );
}
