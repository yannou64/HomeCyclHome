import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../../../../shared/components/ui/dialog';
import { useRouvrirIntervention } from '../../../hooks/useRouvrirIntervention';
import styles from './RouvrirClotureDialog.module.scss';

interface RouvrirClotureDialogProps {
    isOpen: boolean;
    onClose: () => void; // renoncer : rien n'est envoyé au serveur (CA04)
    interventionId: string;
    onRouverte: () => void; // clôture retirée : la fiche se recharge
}

/**
 * Fenêtre de confirmation de « Dé-clôturer » (US-03 « Rouvrir une
 * intervention clôturée 2.0 », RG11, CA03 et CA04 vérifiés à l'écran).
 * Ouverte depuis la fiche par le bouton « Dé-clôturer » ; la requête ne
 * part qu'à la confirmation, « Annuler » ne modifie rien.
 */
export function RouvrirClotureDialog({
    isOpen,
    onClose,
    ...props
}: RouvrirClotureDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className={styles.content}>
                <DialogHeader>
                    <DialogTitle className={styles.title}>
                        Dé-clôturer l&apos;intervention
                    </DialogTitle>
                </DialogHeader>
                {/* Monté à chaque ouverture : l'erreur précédente disparaît */}
                <Confirmation onClose={onClose} {...props} />
            </DialogContent>
        </Dialog>
    );
}

type ConfirmationProps = Omit<RouvrirClotureDialogProps, 'isOpen'>;

function Confirmation({
    interventionId,
    onClose,
    onRouverte,
}: ConfirmationProps) {
    const { rouvrir, isEnvoi, erreur } = useRouvrirIntervention(interventionId);

    return (
        <div className={styles.corps}>
            <p className={styles.message}>
                Rouvrir cette intervention ? Sa date de clôture sera vidée et
                elle reviendra dans « À clôturer ».
            </p>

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
                    type="button"
                    className={styles.submitButton}
                    disabled={isEnvoi}
                    onClick={() =>
                        void rouvrir().then((ok) => ok && onRouverte())
                    }
                >
                    {isEnvoi ? 'En cours…' : 'Dé-clôturer'}
                </button>
            </div>
        </div>
    );
}
