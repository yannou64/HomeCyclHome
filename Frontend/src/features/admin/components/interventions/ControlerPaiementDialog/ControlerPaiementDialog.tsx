import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../../../../shared/components/ui/dialog';
import { useControlerPaiement } from '../../../hooks/useControlerPaiement';
import { SaisiePaiement } from '../SaisiePaiement/SaisiePaiement';
import styles from './ControlerPaiementDialog.module.scss';

interface ControlerPaiementDialogProps {
    isOpen: boolean;
    onClose: () => void;
    interventionId: string;
    prixFige: number; // prix de la prestation, rappelé pour comparer
    onEnregistre: () => void; // enregistré : la fiche se recharge
    onPerime: () => void; // changé entre-temps : la fiche se recharge
}

const euros = new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
});

/**
 * « Contrôler le paiement » (cas d'utilisation « (Admin) Contrôler le
 * paiement et clôturer une intervention 2.0 », US-01), ouvert depuis la
 * fiche d'une Réalisée non clôturée : le paiement à corriger, puis
 * enregistrer. La clôture est un geste distinct, le bouton « Clôturer » de
 * la fiche (écart E1 du 15/12/2026, option A choisie par Yannick le
 * 16/12/2026) : un dialogue ouvert recouvre la fiche, donc « Clôturer »
 * n'est jamais cliquable pendant une correction non enregistrée (RG7). La
 * logique vit dans useControlerPaiement.
 */
export function ControlerPaiementDialog({
    isOpen,
    onClose,
    ...props
}: ControlerPaiementDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className={styles.content}>
                <DialogHeader>
                    <DialogTitle className={styles.title}>
                        Contrôler le paiement
                    </DialogTitle>
                </DialogHeader>
                {/* Monté à chaque ouverture, démonté à la fermeture : le
                    paiement est relu, le formulaire repart de zéro */}
                <FormulaireControle onClose={onClose} {...props} />
            </DialogContent>
        </Dialog>
    );
}

type FormulaireControleProps = Omit<ControlerPaiementDialogProps, 'isOpen'>;

function FormulaireControle({
    interventionId,
    prixFige,
    onClose,
    onEnregistre,
    onPerime,
}: FormulaireControleProps) {
    const f = useControlerPaiement(
        interventionId,
        prixFige,
        onEnregistre,
        onPerime,
    );

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                void f.enregistrer();
            }}
            className={styles.form}
            noValidate
        >
            {f.isLoading && <p className={styles.info}>Chargement…</p>}
            {f.erreurSaisie && (
                <p className={styles.error} role="alert">
                    {f.erreurSaisie}
                </p>
            )}

            {f.paiement && (
                <>
                    {/* Le paiement existant, modifiable tant que
                        l'intervention n'est pas clôturée (RG4) */}
                    <SaisiePaiement
                        valeur={f.paiement}
                        modesPaiement={f.modesPaiement}
                        disabled={f.fige}
                        onChange={f.setPaiement}
                    />

                    {/* Libellé de lecture : le prix à comparer, et le
                        marqueur quand le montant saisi en diffère */}
                    <p className={styles.prix}>
                        Montant de la prestation :{' '}
                        <span className={styles.prixValeur}>
                            {euros.format(prixFige)}
                        </span>
                    </p>
                    {f.ecart && (
                        <p className={styles.alerte} role="status">
                            <span aria-hidden="true">⚠</span> Écart de montant
                        </p>
                    )}
                </>
            )}

            {f.erreur && (
                <p className={styles.error} role="alert">
                    {f.erreur}
                </p>
            )}

            {/* Règle « Dialogue » : « Annuler » à gauche du bouton
                principal, côte à côte, de même largeur */}
            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.cancelButton}
                    onClick={onClose}
                    disabled={f.isEnvoi}
                >
                    Annuler
                </button>
                <button
                    type="submit"
                    className={styles.submitButton}
                    disabled={!f.peutEnregistrer}
                >
                    {f.isEnvoi ? 'En cours…' : 'Enregistrer'}
                </button>
            </div>
        </form>
    );
}
