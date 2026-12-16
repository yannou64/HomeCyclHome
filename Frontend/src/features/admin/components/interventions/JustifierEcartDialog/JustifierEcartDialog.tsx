import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../../../../shared/components/ui/dialog';
import { useCloturerIntervention } from '../../../hooks/useCloturerIntervention';
import styles from './JustifierEcartDialog.module.scss';

interface JustifierEcartDialogProps {
    isOpen: boolean;
    onClose: () => void; // renoncer : rien n'est envoyé au serveur
    interventionId: string;
    onCloturee: () => void; // clôturée : retour à l'onglet Interventions
    onPerime: () => void; // changé entre-temps : la fiche se recharge
}

/**
 * Fenêtre ouverte par « Clôturer » quand le montant enregistré diffère du
 * prix figé (US-02 « Clôturer une intervention 2.0 », RG8, CA06 vérifié à
 * l'écran) : l'écart se justifie avant la clôture. Sans justification, le
 * bouton reste désactivé, et le serveur refuse aussi (CA07).
 */
export function JustifierEcartDialog({
    isOpen,
    onClose,
    ...props
}: JustifierEcartDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            {/* Pas de DialogDescription : le libellé du champ suffit. Radix
                demande alors aria-describedby={undefined}, pour dire que
                l'absence de description est voulue. */}
            <DialogContent
                className={styles.content}
                aria-describedby={undefined}
            >
                <DialogHeader>
                    <DialogTitle className={styles.title}>
                        Clôturer l&apos;intervention
                    </DialogTitle>
                </DialogHeader>
                {/* Monté à chaque ouverture : la saisie et l'erreur
                    précédentes disparaissent */}
                <Justification onClose={onClose} {...props} />
            </DialogContent>
        </Dialog>
    );
}

type JustificationProps = Omit<JustifierEcartDialogProps, 'isOpen'>;

function Justification({
    interventionId,
    onClose,
    onCloturee,
    onPerime,
}: JustificationProps) {
    const { cloturer, isEnvoi, erreur, perime } = useCloturerIntervention(
        interventionId,
        onPerime,
    );
    // Saisie de l'admin : état local, modifié à chaque frappe
    const [justification, setJustification] = useState('');
    // RG8 : un texte fait d'espaces compte comme vide (le serveur aussi)
    const peutCloturer = justification.trim() !== '' && !isEnvoi && !perime;

    return (
        <form
            className={styles.form}
            noValidate
            onSubmit={(e) => {
                e.preventDefault();
                if (!peutCloturer) return;
                void cloturer(justification.trim()).then(
                    (ok) => ok && onCloturee(),
                );
            }}
        >
            <div className={styles.field}>
                <label className={styles.label} htmlFor="justification">
                    Justification de l&apos;écart
                </label>
                <textarea
                    id="justification"
                    className={styles.textarea}
                    value={justification}
                    disabled={isEnvoi || perime}
                    onChange={(e) => setJustification(e.target.value)}
                    rows={3}
                />
            </div>

            {erreur && (
                <p className={styles.error} role="alert">
                    {erreur}
                </p>
            )}

            {/* Règle « Dialogue » : « Annuler » à gauche du bouton
                principal, côte à côte, de même largeur */}
            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.cancelButton}
                    onClick={onClose}
                    disabled={isEnvoi}
                >
                    Annuler
                </button>
                <button
                    type="submit"
                    className={styles.submitButton}
                    disabled={!peutCloturer}
                >
                    {isEnvoi ? 'En cours…' : 'Clôturer'}
                </button>
            </div>
        </form>
    );
}
