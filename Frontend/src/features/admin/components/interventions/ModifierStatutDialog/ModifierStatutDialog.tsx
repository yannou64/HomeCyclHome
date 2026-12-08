import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../../../../shared/components/ui/dialog';
import { useStatutsPermis } from '../../../hooks/useStatutsPermis';
import { useModifierStatut } from '../../../hooks/useModifierStatut';
import { ConfirmationAnnulation } from '../ConfirmationAnnulation/ConfirmationAnnulation';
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
    onModifie: () => void; // statut enregistré : la fiche se recharge
    onStatutModifie: () => void; // changé entre-temps : la fiche se recharge
}

/**
 * « Modifier le statut » (cas d'utilisation « (Admin) Modifier le statut
 * d'une intervention 2.0 »), ouvert depuis la fiche : le choix du nouveau
 * statut parmi ceux que l'API permet (US-01), le motif et l'enregistrement
 * (US-04), la confirmation d'une annulation (US-03). Le paiement de Réalisée
 * (US-02) arrive ensuite.
 */
export function ModifierStatutDialog({
    isOpen,
    onClose,
    interventionId,
    statutAffiche,
    onModifie,
    onStatutModifie,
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
                    onModifie={onModifie}
                    onStatutModifie={onStatutModifie}
                />
            </DialogContent>
        </Dialog>
    );
}

type ChoixStatutProps = Omit<ModifierStatutDialogProps, 'isOpen'>;

function ChoixStatut({
    interventionId,
    statutAffiche,
    onClose,
    onModifie,
    onStatutModifie,
}: ChoixStatutProps) {
    const { statutsPermis, isLoading, error } =
        useStatutsPermis(interventionId);
    const { enregistrer, isEnvoi, erreur } = useModifierStatut(interventionId);
    // '' = aucun statut choisi : l'option d'invite est sélectionnée
    const [choix, setChoix] = useState<InterventionStatut | ''>('');
    const [motif, setMotif] = useState('');
    // Le statut a changé entre-temps : les choix proposés sont périmés,
    // l'admin ferme et rouvre le dialogue sur la fiche rechargée
    const [perime, setPerime] = useState(false);
    // Annulée : demande de confirmation affichée (RG7, CA02 de l'US-03)
    const [confirmation, setConfirmation] = useState(false);

    // Le statut choisi et ses exigences, calculés au rendu (jamais stockés)
    const permis = statutsPermis?.statuts.find((s) => s.statut === choix);
    // Provisoire : Réalisée (paiement, US-02) ne s'enregistre pas encore
    const disponible = !!permis && !permis.paiementRequis;
    const estAnnulation = permis?.statut === 'Annulee';
    const motifManquant = !!permis?.motifObligatoire && motif.trim() === '';
    const peutEnregistrer = disponible && !motifManquant && !isEnvoi && !perime;

    // Envoi au serveur, après confirmation pour une annulation
    const envoyer = async () => {
        if (!statutsPermis || !permis || !peutEnregistrer) return;
        const issue = await enregistrer({
            // Le statut vu à l'ouverture : le serveur refuse s'il a changé
            statutAttendu: statutsPermis.statutActuel,
            nouveauStatut: permis.statut,
            motif: motif.trim() || undefined,
        });
        if (issue === 'ok') onModifie();
        if (issue === 'statut-modifie') {
            setPerime(true);
            setConfirmation(false);
            onStatutModifie();
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!peutEnregistrer) return;
        // Annulée : d'abord la confirmation, dans ce même dialogue ; rien
        // n'est envoyé tant que l'admin n'a pas confirmé (CA03)
        if (estAnnulation) setConfirmation(true);
        else void envoyer();
    };

    return (
        <form onSubmit={handleSubmit} className={styles.form} noValidate>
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
                        disabled={perime || confirmation}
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

            {/* Motif : obligatoire ou facultatif selon la transition (RG7,
                RG9), comme l'API l'indique */}
            {permis && (
                <div className={styles.field}>
                    <label className={styles.label} htmlFor="motif">
                        Motif{' '}
                        {!permis.motifObligatoire && (
                            <span className={styles.optional}>(optionnel)</span>
                        )}
                    </label>
                    <textarea
                        id="motif"
                        className={styles.textarea}
                        value={motif}
                        disabled={perime || confirmation}
                        onChange={(e) => setMotif(e.target.value)}
                        rows={3}
                    />
                </div>
            )}

            {erreur && (
                <p className={styles.error} role="alert">
                    {erreur}
                </p>
            )}

            {confirmation ? (
                <ConfirmationAnnulation
                    isEnvoi={isEnvoi}
                    onRetour={() => setConfirmation(false)}
                    onConfirmer={() => void envoyer()}
                />
            ) : (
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
                        disabled={!peutEnregistrer}
                        title={
                            permis && !disponible
                                ? 'Disponible prochainement'
                                : undefined
                        }
                    >
                        {isEnvoi ? 'En cours…' : 'Enregistrer'}
                    </button>
                </div>
            )}
        </form>
    );
}
