import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../../../../shared/components/ui/dialog';
import { useStatutsPermis } from '../../../hooks/useStatutsPermis';
import type { InterventionStatut } from '../../../types/adminIntervention.types';
import {
    libelleStatut,
    type StatutAffiche,
} from '../../../utils/interventionStatut';
import styles from './ModifierStatutDialog.module.scss';

interface ModifierStatutDialogProps {
    isOpen: boolean;
    onClose: () => void;
    interventionId: string;
    statutAffiche: StatutAffiche; // rappelé en haut du dialogue
}

/**
 * « Modifier le statut » (cas d'utilisation « (Admin) Modifier le statut
 * d'une intervention 2.0 »), ouvert depuis la fiche. US-01 : le choix du
 * nouveau statut, parmi ceux que l'API permet. Les champs exigés (paiement,
 * motif) et l'enregistrement arrivent avec les US-02 à US-04.
 */
export function ModifierStatutDialog({
    isOpen,
    onClose,
    interventionId,
    statutAffiche,
}: ModifierStatutDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className={styles.content}>
                <DialogHeader>
                    <DialogTitle className={styles.title}>
                        Modifier le statut
                    </DialogTitle>
                </DialogHeader>
                {/* Monté à chaque ouverture, démonté à la fermeture : les
                    statuts permis sont relus, le choix repart de zéro */}
                <ChoixStatut
                    interventionId={interventionId}
                    statutAffiche={statutAffiche}
                    onClose={onClose}
                />
            </DialogContent>
        </Dialog>
    );
}

interface ChoixStatutProps {
    interventionId: string;
    statutAffiche: StatutAffiche;
    onClose: () => void;
}

function ChoixStatut({
    interventionId,
    statutAffiche,
    onClose,
}: ChoixStatutProps) {
    const { statutsPermis, isLoading, error } =
        useStatutsPermis(interventionId);
    // '' = aucun statut choisi : l'option d'invite est sélectionnée
    const [choix, setChoix] = useState<InterventionStatut | ''>('');

    return (
        <div className={styles.form}>
            <p className={styles.actuel}>
                Statut actuel :{' '}
                <span className={styles.actuelValeur}>
                    {libelleStatut(statutAffiche)}
                </span>
            </p>

            {isLoading && <p className={styles.info}>Chargement…</p>}
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}

            {statutsPermis && (
                <div className={styles.field}>
                    <label className={styles.label} htmlFor="nouveauStatut">
                        Nouveau statut
                    </label>
                    {/* Seuls les statuts permis par l'API (RG4) : jamais le
                        statut actuel, jamais Réalisée avant le début (RG6) */}
                    <select
                        id="nouveauStatut"
                        className={styles.select}
                        value={choix}
                        // Le statut choisi est retrouvé dans la liste de
                        // l'API : typé sans transtypage, et forcément permis
                        onChange={(e) =>
                            setChoix(
                                statutsPermis.statuts.find(
                                    (s) => s.statut === e.target.value,
                                )?.statut ?? '',
                            )
                        }
                        autoFocus
                    >
                        <option value="" disabled>
                            Choisir un statut
                        </option>
                        {statutsPermis.statuts.map((s) => (
                            <option key={s.statut} value={s.statut}>
                                {libelleStatut(s.statut)}
                            </option>
                        ))}
                    </select>
                </div>
            )}

            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.cancelButton}
                    onClick={onClose}
                >
                    Annuler
                </button>
                {/* Enregistrement livré avec l'US-04 */}
                <button
                    type="button"
                    className={styles.submitButton}
                    disabled
                    title="Disponible prochainement"
                >
                    Enregistrer
                </button>
            </div>
        </div>
    );
}
