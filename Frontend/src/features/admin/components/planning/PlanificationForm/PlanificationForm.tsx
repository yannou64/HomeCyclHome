import { useState } from 'react';
import { usePlanificationActions } from '../../../hooks/usePlanificationActions';
import type {
    EcranPlanification,
    ModeleDetail,
    Periode,
} from '../../../types/planning.types';
import { CalendrierPlanification } from '../CalendrierPlanification/CalendrierPlanification';
import { IntituleChamp } from '../IntituleChamp/IntituleChamp';
import { PeriodeChoix } from '../PeriodeChoix/PeriodeChoix';
import { PlanificationActions } from '../PlanificationActions/PlanificationActions';
import { ReinitialiserPeriodeDialog } from '../ReinitialiserPeriodeDialog/ReinitialiserPeriodeDialog';
import {
    SaisiePlanification,
    type ValeursSaisie,
} from '../SaisiePlanification/SaisiePlanification';
import styles from './PlanificationForm.module.scss';

interface PlanificationFormProps {
    technicienId: string;
    ecran: EcranPlanification; // demain et zones proposées, déjà chargés
    // Présent : écran d'un modèle, prérempli. Absent : planification libre.
    modele?: ModeleDetail;
    onRetour: () => void;
    onSupprimerModele: () => void;
}

/**
 * Écran de planification d'un technicien (« Planifier un technicien 2.0 ») :
 * la période en tête (choix de Yannick du 23/11/2026), puis la saisie
 * partagée (zone, jours, blocs) et la journée type.
 *
 * - Planification libre : tout est vide, aucun modèle (US-01, CA09).
 * - Écran d'un modèle : ses valeurs préremplies et modifiables pour cette
 *   planification sans toucher au modèle ; « Modifier le modèle » les
 *   enregistre dans le modèle, sans confirmation (RG12).
 * - Dans les deux cas, « Générer les créneaux » (US-03) : avertissement si
 *   la période a déjà des créneaux, puis remplacement.
 *
 * Rendu seulement une fois l'écran (et le modèle) chargés : les états
 * s'initialisent au montage avec ces valeurs, sans effet.
 */
export function PlanificationForm({
    technicienId,
    ecran,
    modele,
    onRetour,
    onSupprimerModele,
}: PlanificationFormProps) {
    // Logique des actions (messages, validation, génération en deux
    // temps) : usePlanificationActions. Ce composant garde les champs
    const actions = usePlanificationActions(technicienId, modele?.id);
    const { isSubmitting, error, confirmation } = actions;

    // RG6 : début prérempli avec demain (calculé par l'API), fin vide (CA04)
    const [periode, setPeriode] = useState<Periode>({
        dateDebut: ecran.demain,
        dateFin: '',
    });
    const [intitule, setIntitule] = useState(modele?.intitule ?? '');
    const [valeurs, setValeurs] = useState<ValeursSaisie>(() => ({
        // RG4 : un technicien affecté à une seule zone l'a présélectionnée
        // (CA05) ; un modèle garde la sienne (CA07 de l'US-01)
        zoneId:
            modele?.zoneId ??
            (ecran.zones.length === 1 ? ecran.zones[0].id : ''),
        jours: modele?.jours ?? [],
        blocs: modele?.blocs ?? [],
    }));

    // Toute nouvelle saisie efface les messages de l'action précédente
    const changerValeurs = (v: ValeursSaisie) => {
        setValeurs(v);
        actions.reinitialiserMessages();
    };

    return (
        <div className={styles.wrapper}>
            {/* Règles d'interface : « ← Retour » en haut à gauche */}
            <button type="button" className={styles.retour} onClick={onRetour}>
                ← Retour
            </button>
            <h2 className={styles.titre}>
                {modele ? modele.intitule : 'Planification libre'}
            </h2>

            <SaisiePlanification
                zones={ecran.zones}
                zonesError={null}
                valeurs={valeurs}
                onChange={changerValeurs}
                disabled={isSubmitting}
            >
                {/* CA21 : le planning actuel du technicien, en tête de la
                    colonne de gauche, aligné avec le haut de la journée type
                    (choix de Yannick du 07/12/2026), sur le mois de la date
                    de début. La `key` recrée le calendrier quand ce mois
                    change ; une date effacée retombe sur demain. */}
                <CalendrierPlanification
                    key={(periode.dateDebut || ecran.demain).slice(0, 7)}
                    technicienId={technicienId}
                    dateDebut={periode.dateDebut || ecran.demain}
                />
                <PeriodeChoix
                    valeur={periode}
                    onChange={setPeriode}
                    demain={ecran.demain}
                    disabled={isSubmitting}
                />
                {/* Le titre n'existe que pour un modèle */}
                {modele && (
                    <IntituleChamp
                        valeur={intitule}
                        onChange={setIntitule}
                        disabled={isSubmitting}
                    />
                )}
            </SaisiePlanification>

            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            {confirmation && (
                <p className={styles.confirmation} role="status">
                    {confirmation}
                </p>
            )}

            {/* Boutons de modèle : seulement sur l'écran d'un modèle (CA08,
                CA09 de l'US-01) ; « Générer » partout */}
            <PlanificationActions
                isSubmitting={isSubmitting}
                onGenerer={() => actions.generer(periode, valeurs)}
                onModifierModele={
                    modele
                        ? () => actions.modifierModele(intitule, valeurs)
                        : undefined
                }
                onSupprimerModele={modele ? onSupprimerModele : undefined}
            />

            <ReinitialiserPeriodeDialog
                avertissement={actions.avertissement}
                onAnnuler={actions.annulerGeneration}
                onConfirmer={actions.confirmerGeneration}
            />
        </div>
    );
}
