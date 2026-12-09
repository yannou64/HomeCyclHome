import { Link } from 'react-router-dom';
import { couleurAffichee } from '../../../../shared/utils/couleursZones';
import type { InterventionTechnicien } from '../../types/technicienIntervention.types';
import {
    heureCourte,
    jourCourt,
} from '../../utils/formatInterventionTechnicien';
import styles from './CarteInterventionTechnicien.module.scss';

interface CarteInterventionTechnicienProps {
    intervention: InterventionTechnicien;
    // Card de Non traitées : très minimaliste (RG6)
    minimaliste?: boolean;
}

/**
 * Une card de « Mes interventions » (wireframe de l'espace technicien). Toute
 * la card est un lien vers la fiche (CA16, la fiche arrive avec l'US-02).
 * - Non traitées (CA11) : forfait, date et heure, sans repère (CA14).
 * - Aujourd'hui, À venir (CA12) : forfait, zone dans sa couleur, client,
 *   date et heure, marque et type du vélo ; une pastille quand le client a
 *   joint un commentaire, des photos ou les deux (CA13).
 */
export function CarteInterventionTechnicien({
    intervention: i,
    minimaliste = false,
}: CarteInterventionTechnicienProps) {
    const quand = `${jourCourt(i.debut)} · ${heureCourte(i.debut)}`;

    return (
        <Link to={`/technicien/interventions/${i.id}`} className={styles.card}>
            <div className={styles.entete}>
                <span className={styles.forfait}>{i.forfait}</span>
                {/* repere est toujours faux en Non traitées (API) */}
                {i.repere && (
                    <span
                        className={styles.pastille}
                        role="img"
                        aria-label="Le client a joint un commentaire ou des photos"
                        title="Commentaire ou photos du client"
                    />
                )}
            </div>

            {!minimaliste && i.zone && (
                <span
                    className={styles.zone}
                    // Couleur calculée à l'exécution : style inline
                    style={{ color: couleurAffichee(i.zone) }}
                >
                    {i.zone.nom}
                </span>
            )}

            <span className={styles.quand}>{quand}</span>

            {!minimaliste && (
                <>
                    <span className={styles.client}>
                        {i.client.prenom} {i.client.nom}
                    </span>
                    <dl className={styles.velo}>
                        <div>
                            <dt>Marque</dt>
                            <dd>{i.cycle.marque}</dd>
                        </div>
                        <div>
                            <dt>Type</dt>
                            <dd>{i.cycle.type}</dd>
                        </div>
                    </dl>
                </>
            )}
        </Link>
    );
}
