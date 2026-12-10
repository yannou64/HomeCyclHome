import { useState } from 'react';
import type { Horaire } from '../../../../../shared/types/horaire.types';
import { usePreremplissage } from '../../../hooks/usePreremplissage';
import { useCreerInterventionPourClient } from '../../../hooks/useCreerInterventionPourClient';
import type { DemandeVerifiee } from '../../../types/creationIntervention.types';
import { PreparationForm } from '../PreparationForm/PreparationForm';
import { ChoixHoraireCreation } from '../ChoixHoraireCreation/ChoixHoraireCreation';
import { RecapitulatifCreation } from '../RecapitulatifCreation/RecapitulatifCreation';
import styles from './CreationIntervention.module.scss';

interface CreationInterventionProps {
    // Intervention en conflit d'où part la création, ou null depuis l'onglet
    // Interventions (déclencheurs du cas d'utilisation)
    depuisId: string | null;
    onRetour: () => void; // vers la fiche d'origine, ou vers la liste
    onCree: () => void; // intervention enregistrée (RG15)
}

/**
 * Page unique de création d'une intervention pour un client (« (Admin)
 * Créer une intervention pour un client 2.0 », choix de Yannick du
 * 10/12/2026). Trois étapes ouvertes l'une sous l'autre : la demande
 * (US-01), l'horaire (US-02), le récapitulatif et la confirmation (US-03).
 * Depuis un conflit, le formulaire attend les valeurs reprises (RG3).
 */
export function CreationIntervention({
    depuisId,
    onRetour,
    onCree,
}: CreationInterventionProps) {
    const { preremplissage, isLoading, error } = usePreremplissage(depuisId);
    const enAttente = depuisId !== null && preremplissage === null;
    const { creer, isEnvoi } = useCreerInterventionPourClient();

    // La demande vérifiée, puis l'horaire choisi. Modifier la demande
    // referme les étapes suivantes.
    const [demande, setDemande] = useState<DemandeVerifiee | null>(null);
    const [horaire, setHoraire] = useState<Horaire | null>(null);
    // Incrémenté pour relire les horaires (horaire pris entre-temps)
    const [lectureHoraires, setLectureHoraires] = useState(0);
    // Message affiché au-dessus du calendrier, ou sur le récapitulatif
    const [messageHoraire, setMessageHoraire] = useState<string | null>(null);
    const [erreurConfirmation, setErreurConfirmation] = useState<string | null>(
        null,
    );

    const ouvrirHoraire = (d: DemandeVerifiee | null) => {
        setDemande(d);
        setHoraire(null);
        setMessageHoraire(null);
        setErreurConfirmation(null);
    };
    const choisirHoraire = (h: Horaire) => {
        setHoraire(h);
        setMessageHoraire(null);
        setErreurConfirmation(null);
    };

    const confirmer = async () => {
        if (!demande || !horaire) return;
        const r = await creer({
            clientId: demande.clientId,
            adresseId: demande.adresseId,
            cycleId: demande.cycleId,
            forfaitId: demande.forfaitId,
            debut: horaire.debut,
            commentaire: demande.commentaire.trim() || undefined,
            interventionEnConflitId: depuisId ?? undefined,
        });
        if (r.issue === 'creee') {
            onCree();
        } else if (r.issue === 'horaire-indisponible') {
            // CA08 : retour au calendrier, relu, avec le message du serveur
            setHoraire(null);
            setLectureHoraires((n) => n + 1);
            setMessageHoraire(r.message);
        } else {
            setErreurConfirmation(r.message);
        }
    };

    return (
        <div className={styles.wrapper}>
            {/* « ← Retour » en haut à gauche (règles d'interface) */}
            <button type="button" className={styles.retour} onClick={onRetour}>
                ← Retour
            </button>
            <h2 className={styles.titre}>Nouvelle intervention</h2>

            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            {isLoading && <p className={styles.info}>Chargement…</p>}

            {!enAttente && (
                <PreparationForm
                    preremplissage={preremplissage}
                    onAnnuler={onRetour}
                    onDemandeVerifiee={ouvrirHoraire}
                    onDemandeModifiee={() => ouvrirHoraire(null)}
                />
            )}

            {demande && messageHoraire && (
                <p className={styles.error} role="alert">
                    {messageHoraire}
                </p>
            )}
            {demande && !horaire && (
                <ChoixHoraireCreation
                    // Une autre demande, ou une relecture : le calendrier
                    // repart de zéro
                    key={`${demande.clientId}|${demande.adresseId}|${demande.cycleId}|${demande.forfaitId}|${lectureHoraires}`}
                    demande={demande}
                    dateOrigine={preremplissage?.dateOrigine ?? null}
                    onContinuer={choisirHoraire}
                />
            )}
            {demande && horaire && (
                <RecapitulatifCreation
                    demande={demande}
                    horaire={horaire}
                    isEnvoi={isEnvoi}
                    erreur={erreurConfirmation}
                    onConfirmer={confirmer}
                    // Étape précédente : le calendrier, pour un autre horaire
                    onRetour={() => {
                        setHoraire(null);
                        setErreurConfirmation(null);
                    }}
                />
            )}
        </div>
    );
}
