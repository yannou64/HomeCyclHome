import { useFicheIntervention } from '../../../hooks/useFicheIntervention';
import {
    libelleStatut,
    statutAffiche,
} from '../../../utils/interventionStatut';
import { formaterJour } from '../../../utils/jourCalendrier';
import { FicheActions } from '../FicheActions/FicheActions';
import { FicheBlocClient } from '../FicheBlocClient/FicheBlocClient';
import { FicheBlocPaiement } from '../FicheBlocPaiement/FicheBlocPaiement';
import { FicheBlocPlanning } from '../FicheBlocPlanning/FicheBlocPlanning';
import { FicheCommentaire } from '../FicheCommentaire/FicheCommentaire';
import styles from './FicheIntervention.module.scss';

interface FicheInterventionProps {
    interventionId: string;
    onRetour: () => void;
}

// Heure de début à Paris, « 08:30 »
function heureAParis(instant: string): string {
    return new Date(instant).toLocaleTimeString('fr-FR', {
        timeZone: 'Europe/Paris',
        hour: '2-digit',
        minute: '2-digit',
    });
}

/**
 * Fiche d'une intervention (US-02 « Consulter la fiche d'une intervention
 * 2.0 »), ouverte depuis un onglet de la supervision : les actions permises,
 * puis les blocs client, paiement, planning et commentaire partagé.
 */
export function FicheIntervention({
    interventionId,
    onRetour,
}: FicheInterventionProps) {
    const f = useFicheIntervention(interventionId);
    const fiche = f.fiche;

    return (
        <div className={styles.wrapper}>
            {/* « ← Retour » en haut à gauche ; les actions à droite */}
            <div className={styles.barreHaut}>
                <button
                    type="button"
                    className={styles.retour}
                    onClick={onRetour}
                >
                    ← Retour
                </button>
                {fiche && <FicheActions actions={fiche.actions} />}
            </div>

            {f.error && (
                <p className={styles.error} role="alert">
                    {f.error}
                </p>
            )}
            {f.isLoading && !fiche && (
                <p className={styles.info}>Chargement…</p>
            )}

            {fiche && (
                <>
                    <div className={styles.entete}>
                        <h2 className={styles.titre}>
                            Intervention du {formaterJour(f.jour)} à{' '}
                            {heureAParis(fiche.dateDebut)}
                            <span className={styles.duree}>
                                {' '}
                                · {fiche.dureeMinutes} min
                            </span>
                        </h2>
                        <span
                            className={`${styles.badge} ${styles[`badge${statutAffiche(fiche)}`]}`}
                        >
                            {libelleStatut(statutAffiche(fiche))}
                        </span>
                    </div>

                    <div className={styles.grille}>
                        <FicheBlocClient fiche={fiche} />
                        <FicheBlocPaiement fiche={fiche} />
                    </div>
                    <FicheBlocPlanning
                        fiche={fiche}
                        jour={f.jour}
                        calendrier={f.calendrier}
                        onMoisChange={f.changerMois}
                    />
                    <FicheCommentaire
                        commentaire={fiche.commentairePartage}
                        onAjouter={f.ajouterCommentaire}
                        isEnvoi={f.isEnvoi}
                        erreur={f.erreurEnvoi}
                    />
                </>
            )}
        </div>
    );
}
