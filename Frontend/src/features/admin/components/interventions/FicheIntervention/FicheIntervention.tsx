import { useState } from 'react';
import { useFicheIntervention } from '../../../hooks/useFicheIntervention';
import { statutAffiche } from '../../../utils/interventionStatut';
import { FicheEntete } from '../FicheEntete/FicheEntete';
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
    // « Créer une nouvelle intervention » (intervention en conflit)
    onCreerIntervention: () => void;
    // Rappel affiché en tête, après la création d'une nouvelle intervention
    // depuis celle-ci (RG15 de « Créer une intervention pour un client »)
    rappel?: string | null;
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
    onCreerIntervention,
    rappel,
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

            {rappel && (
                <p className={styles.rappel} role="status">
                    {rappel}
                </p>
            )}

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
                    <FicheEntete
                        fiche={fiche}
                        jour={f.jour}
                        actions={actionsEntete ?? []}
                        onAction={(a) => {
                            if (a === 'modifier-statut') {
                                setModifierStatutOuvert(true);
                            } else if (a === 'creer-intervention') {
                                onCreerIntervention();
                            }
                        }}
                    />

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
                            photosTechnicien={fiche.photosTechnicien}
                            onAjouter={f.ajouterCommentaire}
                            isEnvoi={f.isEnvoi}
                            erreur={f.erreurEnvoi}
                        />
                        <div className={styles.cloture}>
                            <FicheCloture
                                interventionId={fiche.id}
                                prixFige={fiche.prixFige}
                                ecartMontant={fiche.ecartMontant}
                                actions={actionsCloture ?? []}
                                onRecharger={f.recharger}
                                // CA19 de « Clôturer une intervention » :
                                // le chemin de « ← Retour », qui relit la
                                // liste et ses compteurs
                                onCloturee={onRetour}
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
