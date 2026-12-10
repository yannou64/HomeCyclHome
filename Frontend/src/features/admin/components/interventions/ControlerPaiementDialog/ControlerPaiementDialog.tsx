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
 * paiement et clôturer une intervention 2.0 »), ouvert depuis la fiche d'une
 * Réalisée non clôturée : le paiement à corriger (US-01), la case
 * « Clôturer » et la justification d'un écart (US-02), enregistrés d'un seul
 * geste (choix de Yannick du 09/12/2026). La logique vit dans
 * useControlerPaiement.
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

                    {/* RG7 : la clôture est une case, enregistrée par le
                        bouton « Enregistrer » ; non cochée, l'intervention
                        reste dans « À clôturer » (RG9) */}
                    <label className={styles.case}>
                        <input
                            type="checkbox"
                            checked={f.cloturer}
                            disabled={f.fige}
                            onChange={(e) => f.setCloturer(e.target.checked)}
                        />
                        Clôturer l&apos;intervention
                    </label>

                    {/* RG8 : en cas d'écart, la clôture exige une
                        justification (CA06, CA07) */}
                    {f.justificationVisible && (
                        <div className={styles.field}>
                            <label
                                className={styles.label}
                                htmlFor="justification"
                            >
                                Justification de l&apos;écart
                            </label>
                            <textarea
                                id="justification"
                                className={styles.textarea}
                                value={f.justification}
                                disabled={f.fige}
                                onChange={(e) =>
                                    f.setJustification(e.target.value)
                                }
                                rows={3}
                            />
                        </div>
                    )}
                </>
            )}

            {f.erreur && (
                <p className={styles.error} role="alert">
                    {f.erreur}
                </p>
            )}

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
