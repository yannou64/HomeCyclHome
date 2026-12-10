import { useState } from 'react';
import type { Horaire } from '../../../../../shared/types/horaire.types';
import { formatRecapitulatif } from '../../../../../shared/utils/horaires';
import { usePreremplissage } from '../../../hooks/usePreremplissage';
import type { DemandeVerifiee } from '../../../types/creationIntervention.types';
import { PreparationForm } from '../PreparationForm/PreparationForm';
import { ChoixHoraireCreation } from '../ChoixHoraireCreation/ChoixHoraireCreation';
import styles from './CreationIntervention.module.scss';

interface CreationInterventionProps {
    // Intervention en conflit d'où part la création, ou null depuis l'onglet
    // Interventions (déclencheurs du cas d'utilisation)
    depuisId: string | null;
    onRetour: () => void; // vers la fiche d'origine, ou vers la liste
}

/**
 * Page unique de création d'une intervention pour un client (« (Admin)
 * Créer une intervention pour un client 2.0 », choix de Yannick du
 * 10/12/2026). Depuis un conflit, le formulaire attend les valeurs reprises
 * (RG3) avant de s'afficher : il s'initialise une seule fois avec elles.
 */
export function CreationIntervention({
    depuisId,
    onRetour,
}: CreationInterventionProps) {
    const { preremplissage, isLoading, error } = usePreremplissage(depuisId);
    const enAttente = depuisId !== null && preremplissage === null;
    // Étapes de la page unique, ouvertes l'une après l'autre : la demande
    // vérifiée (US-01), puis l'horaire choisi (US-02). Modifier la demande
    // referme l'horaire.
    const [demande, setDemande] = useState<DemandeVerifiee | null>(null);
    const [horaire, setHoraire] = useState<Horaire | null>(null);
    const fermerHoraire = () => {
        setDemande(null);
        setHoraire(null);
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
                    onDemandeVerifiee={(d) => {
                        setDemande(d);
                        setHoraire(null);
                    }}
                    onDemandeModifiee={fermerHoraire}
                />
            )}

            {demande && (
                <ChoixHoraireCreation
                    // Une autre demande : le calendrier repart de zéro
                    key={`${demande.adresseId}|${demande.cycleId}|${demande.forfaitId}|${demande.clientId}`}
                    demande={demande}
                    dateOrigine={preremplissage?.dateOrigine ?? null}
                    onContinuer={setHoraire}
                />
            )}

            {horaire && (
                <p className={styles.info}>
                    Horaire retenu : {formatRecapitulatif(horaire)}. La
                    confirmation est livrée avec l’US-03.
                </p>
            )}
        </div>
    );
}
