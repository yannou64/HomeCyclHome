import { useState } from 'react';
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
import { ModifierStatutDialog } from '../ModifierStatutDialog/ModifierStatutDialog';
import { FicheCloture } from '../FicheCloture/FicheCloture';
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
 * 2.0 »), d'après le wireframe « intervention 2.0 » : en-tête (client,
 * statut et actions), bloc client, bloc planning, puis un bloc qui réunit le
 * commentaire partagé et le paiement.
 */
export function FicheIntervention({
    interventionId,
    onRetour,
}: FicheInterventionProps) {
    const f = useFicheIntervention(interventionId);
    const fiche = f.fiche;
    // Dialogue « Modifier le statut » ouvert : état d'un geste de l'admin,
    // modifié dans le gestionnaire du clic
    const [modifierStatutOuvert, setModifierStatutOuvert] = useState(false);

    // Les actions de clôture vont avec le paiement, en bas (wireframe) ; les
    // autres dans l'en-tête, à côté du statut
    const actionsCloture = fiche?.actions.filter(
        (a) => a === 'cloturer' || a === 'decocher-cloture',
    );
    const actionsEntete = fiche?.actions.filter(
        (a) => a !== 'cloturer' && a !== 'decocher-cloture',
    );

    return (
        <div className={styles.wrapper}>
            {/* « ← Retour » en haut à gauche, jamais en bas (règles
                d'interface) */}
            <button type="button" className={styles.retour} onClick={onRetour}>
                ← Retour
            </button>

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
                    <header className={styles.entete}>
                        <div>
                            <h2 className={styles.titre}>
                                Intervention pour{' '}
                                <span className={styles.client}>
                                    {fiche.client.prenom} {fiche.client.nom}
                                </span>
                            </h2>
                            <p className={styles.quand}>
                                {formaterJour(f.jour)} à{' '}
                                {heureAParis(fiche.dateDebut)} ·{' '}
                                {fiche.dureeMinutes} min
                            </p>
                        </div>
                        <div className={styles.statut}>
                            <span
                                className={`${styles.badge} ${styles[`badge${statutAffiche(fiche)}`]}`}
                            >
                                {libelleStatut(statutAffiche(fiche))}
                            </span>
                            <FicheActions
                                actions={actionsEntete ?? []}
                                onAction={(a) =>
                                    a === 'modifier-statut' &&
                                    setModifierStatutOuvert(true)
                                }
                            />
                        </div>
                    </header>

                    <FicheBlocClient fiche={fiche} />

                    <FicheBlocPlanning
                        fiche={fiche}
                        jour={f.jour}
                        calendrier={f.calendrier}
                        onMoisChange={f.changerMois}
                    />

                    {/* Paiement en haut, commentaire dessous : une grille à
                        zones nommées, dans laquelle les deux composants
                        placent leurs éléments (display: contents). L'ordre
                        du code suit celui de l'écran, pour le clavier et les
                        lecteurs d'écran. */}
                    <section className={styles.blocBas}>
                        <FicheBlocPaiement fiche={fiche} />
                        <FicheCommentaire
                            commentaire={fiche.commentairePartage}
                            onAjouter={f.ajouterCommentaire}
                            isEnvoi={f.isEnvoi}
                            erreur={f.erreurEnvoi}
                        />
                        <div className={styles.cloture}>
                            <FicheCloture
                                interventionId={fiche.id}
                                prixFige={fiche.prixFige}
                                actions={actionsCloture ?? []}
                                onRecharger={f.recharger}
                            />
                        </div>
                    </section>

                    <ModifierStatutDialog
                        isOpen={modifierStatutOuvert}
                        onClose={() => setModifierStatutOuvert(false)}
                        interventionId={fiche.id}
                        statutAffiche={statutAffiche(fiche)}
                        // Enregistré : on ferme, la fiche relue montre le
                        // nouveau statut et la trace en tête du commentaire
                        onModifie={() => {
                            setModifierStatutOuvert(false);
                            f.recharger();
                        }}
                        // Changé entre-temps (RG11) : la fiche se recharge,
                        // le dialogue reste ouvert avec le message
                        onStatutModifie={f.recharger}
                    />
                </>
            )}
        </div>
    );
}
