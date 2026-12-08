import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../../../../shared/components/ui/dialog';
import { useFormulaireStatut } from '../../../hooks/useFormulaireStatut';
import { ConfirmationAnnulation } from '../ConfirmationAnnulation/ConfirmationAnnulation';
import { SaisiePaiement } from '../SaisiePaiement/SaisiePaiement';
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
    onModifie: () => void; // statut enregistré : la fiche se recharge
    onStatutModifie: () => void; // changé entre-temps : la fiche se recharge
}

/**
 * « Modifier le statut » (cas d'utilisation « (Admin) Modifier le statut
 * d'une intervention 2.0 »), ouvert depuis la fiche : le choix du nouveau
 * statut parmi ceux que l'API permet (US-01), le paiement d'un passage en
 * Réalisée (US-02), la confirmation d'une annulation (US-03), le motif et
 * l'enregistrement (US-04). La logique vit dans useFormulaireStatut.
 */
export function ModifierStatutDialog({
    isOpen,
    onClose,
    ...props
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
                    statuts permis sont relus, le formulaire repart de zéro */}
                <FormulaireStatut onClose={onClose} {...props} />
            </DialogContent>
        </Dialog>
    );
}

type FormulaireStatutProps = Omit<ModifierStatutDialogProps, 'isOpen'>;

function FormulaireStatut({
    interventionId,
    statutAffiche,
    onClose,
    onModifie,
    onStatutModifie,
}: FormulaireStatutProps) {
    const f = useFormulaireStatut(interventionId, onModifie, onStatutModifie);

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                f.soumettre();
            }}
            className={styles.form}
            noValidate
        >
            <p className={styles.actuel}>
                Statut actuel :{' '}
                <span className={styles.actuelValeur}>
                    {libelleStatut(statutAffiche)}
                </span>
            </p>

            {f.isLoading && <p className={styles.info}>Chargement…</p>}
            {f.error && (
                <p className={styles.error} role="alert">
                    {f.error}
                </p>
            )}

            {f.statutsPermis && (
                <div className={styles.field}>
                    <label className={styles.label} htmlFor="nouveauStatut">
                        Nouveau statut
                    </label>
                    {/* Seuls les statuts permis par l'API (RG4) : jamais le
                        statut actuel, jamais Réalisée avant le début (RG6) */}
                    <select
                        id="nouveauStatut"
                        className={styles.select}
                        value={f.choix}
                        disabled={f.fige}
                        onChange={(e) => f.choisir(e.target.value)}
                        autoFocus
                    >
                        <option value="" disabled>
                            Choisir un statut
                        </option>
                        {f.statutsPermis.statuts.map((s) => (
                            <option key={s.statut} value={s.statut}>
                                {libelleStatut(s.statut)}
                            </option>
                        ))}
                    </select>
                </div>
            )}

            {/* Réalisée : le paiement, prérempli par l'API (RG5) */}
            {f.paiementRequis && f.erreurSaisie && (
                <p className={styles.error} role="alert">
                    {f.erreurSaisie}
                </p>
            )}
            {f.paiementRequis && f.paiement && (
                <SaisiePaiement
                    valeur={f.paiement}
                    modesPaiement={f.modesPaiement}
                    disabled={f.fige}
                    onChange={f.setPaiement}
                />
            )}

            {/* Motif : obligatoire ou facultatif selon la transition (RG7,
                RG9), comme l'API l'indique */}
            {f.permis && (
                <div className={styles.field}>
                    <label className={styles.label} htmlFor="motif">
                        Motif{' '}
                        {!f.permis.motifObligatoire && (
                            <span className={styles.optional}>(optionnel)</span>
                        )}
                    </label>
                    <textarea
                        id="motif"
                        className={styles.textarea}
                        value={f.motif}
                        disabled={f.fige}
                        onChange={(e) => f.setMotif(e.target.value)}
                        rows={3}
                    />
                </div>
            )}

            {f.erreur && (
                <p className={styles.error} role="alert">
                    {f.erreur}
                </p>
            )}

            {f.confirmation ? (
                <ConfirmationAnnulation
                    isEnvoi={f.isEnvoi}
                    onRetour={f.renoncer}
                    onConfirmer={() => void f.envoyer()}
                />
            ) : (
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
            )}
        </form>
    );
}
