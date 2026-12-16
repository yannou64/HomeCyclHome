import { useState } from 'react';
import { EtapeTunnel } from '../../../../../shared/components/EtapeTunnel/EtapeTunnel';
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
 * Création d'une intervention pour un client (« (Admin) Créer une
 * intervention pour un client 2.0 ») : trois étapes, **une seule visible à la
 * fois** (règle « Étapes d'un tunnel », recette du 11/12/2026) : la demande
 * (US-01), l'horaire (US-02), le récapitulatif et la confirmation (US-03).
 * Depuis un conflit, le formulaire attend les valeurs reprises (RG3).
 *
 * Navigation (choix de Yannick du 15/12/2026) : « ← Retour » revient à
 * l'étape précédente (à la première, il quitte) ; « Annuler » quitte la
 * création, vers la fiche d'origine ou la liste.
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

    // L'étape visible se déduit de l'état : pas de demande vérifiée → la
    // demande ; une demande sans horaire → l'horaire ; sinon le récapitulatif
    const etape = !demande ? 'demande' : !horaire ? 'horaire' : 'recapitulatif';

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
        <>
            {enAttente ? (
                // Préremplissage d'un conflit en cours de lecture (ou en
                // échec) : la card reste, avec « ← Retour » pour quitter
                <EtapeTunnel
                    variante="admin"
                    titre="Nouvelle intervention"
                    onRetour={onRetour}
                >
                    {error ? (
                        <p className={styles.error} role="alert">
                            {error}
                        </p>
                    ) : (
                        isLoading && <p className={styles.info}>Chargement…</p>
                    )}
                </EtapeTunnel>
            ) : (
                // Gardé monté, mais caché aux étapes suivantes : React
                // conserve sa saisie si l'admin revient à la demande
                <div hidden={etape !== 'demande'}>
                    <PreparationForm
                        preremplissage={preremplissage}
                        onAnnuler={onRetour}
                        onDemandeVerifiee={ouvrirHoraire}
                        onDemandeModifiee={() => ouvrirHoraire(null)}
                    />
                </div>
            )}

            {etape === 'horaire' && demande && (
                <ChoixHoraireCreation
                    // Une autre demande, ou une relecture : le calendrier
                    // repart de zéro
                    key={`${demande.clientId}|${demande.adresseId}|${demande.cycleId}|${demande.forfaitId}|${lectureHoraires}`}
                    demande={demande}
                    dateOrigine={preremplissage?.dateOrigine ?? null}
                    message={messageHoraire}
                    onContinuer={choisirHoraire}
                    // Étape précédente : la demande, saisie conservée
                    onRetour={() => ouvrirHoraire(null)}
                    onAnnuler={onRetour}
                />
            )}
            {etape === 'recapitulatif' && demande && horaire && (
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
                    onAnnuler={onRetour}
                />
            )}
        </>
    );
}
