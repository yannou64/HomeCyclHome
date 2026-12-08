import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '../../../../../shared/components/ui/dialog';
import { getApiErrorMessage } from '../../../../../shared/utils/apiError';
import type { AvertissementLiberation } from '../../../hooks/useLiberationPlanning';
import { formaterHeure } from '../../../utils/blocsHoraires';
import { formaterJour } from '../../../utils/jourCalendrier';
import styles from './LibererPlageDialog.module.scss';

interface LibererPlageDialogProps {
    avertissement: AvertissementLiberation | null; // null : fenêtre fermée
    onAnnuler: () => void; // rien n'est modifié (CA04)
    onConfirmer: () => Promise<void>; // libère la plage (CA05)
}

/** « 1 créneau supprimé », « 3 créneaux supprimés » : accord avec le nombre. */
const compter = (n: number, singulier: string, pluriel: string) =>
    `${n} ${n > 1 ? pluriel : singulier}`;

/** « du 08/12 à 14:00 au 08/12 à 18:00 », ou « à partir du 08/12 à 14:00 ». */
function decrirePlage({ saisie }: AvertissementLiberation): string {
    const debut = `${formaterJour(saisie.dateDebut)} à ${formaterHeure(saisie.heureDebut)}`;
    if (
        saisie.aPartirDeCeMoment ||
        !saisie.dateFin ||
        saisie.heureFin === undefined
    ) {
        return `à partir du ${debut}`;
    }
    return `du ${debut} au ${formaterJour(saisie.dateFin)} à ${formaterHeure(saisie.heureFin)}`;
}

/**
 * Avertissement avant la libération (US-02, RG7) : le nombre de créneaux
 * supprimés, d'interventions touchées, et le caractère irréversible. Rien
 * n'est appliqué sans confirmation, donnée dans cette même fenêtre (règles
 * d'interface).
 */
export function LibererPlageDialog({
    avertissement,
    onAnnuler,
    onConfirmer,
}: LibererPlageDialogProps) {
    return (
        <Dialog
            open={avertissement !== null}
            onOpenChange={(open) => !open && onAnnuler()}
        >
            <DialogContent className={styles.content}>
                {avertissement && (
                    <>
                        <DialogHeader>
                            <DialogTitle className={styles.title}>
                                Libérer le planning
                            </DialogTitle>
                            <DialogDescription className={styles.message}>
                                Les créneaux du technicien{' '}
                                {decrirePlage(avertissement)} seront supprimés :{' '}
                                {compter(
                                    avertissement.apercu.creneauxSupprimes,
                                    'créneau supprimé',
                                    'créneaux supprimés',
                                )}
                                ,{' '}
                                {compter(
                                    avertissement.apercu.interventionsTouchees,
                                    'intervention touchée',
                                    'interventions touchées',
                                )}
                                .
                                {avertissement.apercu.interventionsTouchees >
                                    0 && (
                                    <>
                                        <br />
                                        Les interventions planifiées concernées
                                        passeront en conflit.
                                    </>
                                )}
                                <br />
                                <strong>
                                    Cette suppression est irréversible.
                                </strong>
                            </DialogDescription>
                        </DialogHeader>
                        <LibererPlageContenu
                            onAnnuler={onAnnuler}
                            onConfirmer={onConfirmer}
                        />
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

interface LibererPlageContenuProps {
    onAnnuler: () => void;
    onConfirmer: () => Promise<void>;
}

// Rendu dans <DialogContent>, que Radix démonte à la fermeture : l'erreur et
// l'envoi repartent à zéro à chaque ouverture (Frontend/CLAUDE.md, section 5)
function LibererPlageContenu({
    onAnnuler,
    onConfirmer,
}: LibererPlageContenuProps) {
    const [error, setError] = useState<string | null>(null);
    const [isLiberating, setIsLiberating] = useState(false);

    const handleConfirm = async () => {
        setIsLiberating(true);
        setError(null);
        try {
            await onConfirmer(); // le parent ferme la fenêtre et confirme
        } catch (err) {
            // Refus (planning modifié entre-temps, début passé…) : la
            // fenêtre reste ouverte et affiche le message de l'API
            setError(getApiErrorMessage(err, 'Une erreur est survenue.'));
            setIsLiberating(false);
        }
    };

    return (
        <>
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            {/* « Annuler » juste à gauche du bouton principal */}
            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.boutonSecondaire}
                    onClick={onAnnuler}
                    disabled={isLiberating}
                >
                    Annuler
                </button>
                <button
                    type="button"
                    className={styles.boutonDanger}
                    onClick={handleConfirm}
                    disabled={isLiberating}
                >
                    {isLiberating ? 'Libération…' : 'Supprimer les créneaux'}
                </button>
            </div>
        </>
    );
}
