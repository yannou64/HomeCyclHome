import { useState } from 'react';
import { useLiberationPlanning } from '../../../hooks/useLiberationPlanning';
import type {
    LibererPayload,
    TechnicienNomme,
} from '../../../types/planning.types';
import { CalendrierPlanification } from '../CalendrierPlanification/CalendrierPlanification';
import { LibererPlageDialog } from '../LibererPlageDialog/LibererPlageDialog';
import {
    SaisieLiberation,
    type ValeursLiberation,
} from '../SaisieLiberation/SaisieLiberation';
import styles from './LiberationForm.module.scss';

interface LiberationFormProps {
    technicien: TechnicienNomme;
    aujourdHui: string; // 'AAAA-MM-JJ' à Paris, renvoyé par l'API (CA04)
    onRetour: () => void;
}

/**
 * Plage saisie → corps de la requête. Avec la case cochée, la fin n'est pas
 * envoyée (RG5) ; sans elle, une fin incomplète est envoyée telle quelle et
 * le serveur la refuse avec son message (CA10).
 */
function versPayload(
    v: ValeursLiberation & { heureDebut: number },
): LibererPayload {
    if (v.aPartirDeCeMoment) {
        return {
            dateDebut: v.dateDebut,
            heureDebut: v.heureDebut,
            aPartirDeCeMoment: true,
        };
    }
    return {
        dateDebut: v.dateDebut,
        heureDebut: v.heureDebut,
        aPartirDeCeMoment: false,
        dateFin: v.dateFin || undefined,
        heureFin: v.heureFin ?? undefined,
    };
}

/**
 * Écran de libération d'un technicien (« Libérer le planning d'un
 * technicien 2.0 ») : la plage à libérer, et à côté le planning actuel du
 * technicien (écart du 08/12/2026). Rendu une fois la date du jour chargée :
 * les champs s'initialisent au montage avec elle, sans effet.
 *
 * US-01 : à l'ouverture, début et fin préremplis avec aujourd'hui (CA04) ;
 * « Libérer les créneaux » fait valider la plage par le serveur, sans rien
 * supprimer (CA15).
 * US-02 : une plage valide ouvre l'avertissement ; confirmée, elle est
 * libérée, le résultat s'affiche et le planning se recharge.
 */
export function LiberationForm({
    technicien,
    aujourdHui,
    onRetour,
}: LiberationFormProps) {
    const actions = useLiberationPlanning(technicien.id);
    const { isSubmitting, error, confirmation } = actions;
    const [valeurs, setValeurs] = useState<ValeursLiberation>({
        dateDebut: aujourdHui,
        heureDebut: null,
        aPartirDeCeMoment: false,
        dateFin: aujourdHui,
        heureFin: null,
    });

    const changer = (v: ValeursLiberation) => {
        setValeurs(v);
        actions.reinitialiserMessages(); // une nouvelle saisie efface les messages
    };

    const valider = () => {
        const { heureDebut } = valeurs;
        // Sans heure de début, rien à envoyer : message tout de suite
        if (heureDebut === null) {
            actions.setError('Choisissez l’heure de début.');
            return;
        }
        void actions.valider(versPayload({ ...valeurs, heureDebut }));
    };

    return (
        <div className={styles.wrapper}>
            {/* Règles d'interface : « ← Retour » en haut à gauche */}
            <button type="button" className={styles.retour} onClick={onRetour}>
                ← Retour
            </button>
            <h2 className={styles.titre}>
                Libérer le planning —{' '}
                <span className={styles.technicien}>
                    {technicien.prenom} {technicien.nom}
                </span>
            </h2>

            <div className={styles.colonnes}>
                <SaisieLiberation
                    valeurs={valeurs}
                    onChange={changer}
                    aujourdHui={aujourdHui}
                    disabled={isSubmitting}
                />
                {/* Le planning actuel, sur le mois de la date de début ; la
                    `key` recrée le calendrier quand ce mois change, et
                    après chaque libération (planning à jour) */}
                <CalendrierPlanification
                    key={`${(valeurs.dateDebut || aujourdHui).slice(0, 7)}-${actions.version}`}
                    technicienId={technicien.id}
                    dateDebut={valeurs.dateDebut || aujourdHui}
                />
            </div>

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

            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.boutonPrincipal}
                    onClick={valider}
                    disabled={isSubmitting}
                >
                    {isSubmitting ? 'Patientez…' : 'Libérer les créneaux'}
                </button>
            </div>

            <LibererPlageDialog
                avertissement={actions.avertissement}
                onAnnuler={actions.annuler}
                onConfirmer={actions.confirmer}
            />
        </div>
    );
}
