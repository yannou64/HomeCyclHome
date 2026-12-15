import { useState } from 'react';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { Form } from '../../../../shared/components/Form/Form';
import type {
    DeclarationPayload,
    SaisieDeclaration,
} from '../../types/technicienIntervention.types';
import { prixEnEuros } from '../../utils/formatInterventionTechnicien';
import {
    estMontantEnCours,
    montantPourSaisie,
    montantVersNombre,
} from '../../utils/montantSaisi';
import styles from './FormulairePaiement.module.scss';

interface FormulairePaiementProps {
    saisie: SaisieDeclaration;
    erreur: string | null;
    isVerifying: boolean;
    onAnnuler: () => void;
    onValider: (payload: DeclarationPayload) => Promise<void>;
}

/**
 * Le formulaire, monté une fois le prix connu : ses champs s'initialisent
 * avec lui par `useState(() => …)`, sans effet (Frontend/CLAUDE.md, section 5).
 */
export function FormulairePaiement({
    saisie,
    erreur,
    isVerifying,
    onAnnuler,
    onValider,
}: FormulairePaiementProps) {
    // RG3 : le montant encaissé est prérempli avec le prix figé
    const [montant, setMontant] = useState(() =>
        montantPourSaisie(saisie.prix),
    );
    const [mode, setMode] = useState('');
    const [commentaire, setCommentaire] = useState('');

    const valider = () =>
        void onValider({
            // Champ vide : rien n'est envoyé, le serveur renvoie le message
            // précis (« obligatoire »)
            montant: montantVersNombre(montant),
            mode: mode || undefined,
            commentaire: commentaire.trim() || undefined,
        });

    return (
        <Form className={styles.formulaire} onSubmit={valider}>
            {/* RG3 : le prix de la prestation, en lecture seule (libellé de
                lecture : 16 px, couleur des libellés) */}
            <dl className={styles.prix}>
                <dt>Prix de la prestation</dt>
                <dd>{prixEnEuros(saisie.prix)}</dd>
            </dl>

            <div className={styles.field}>
                <label htmlFor="montant" className={styles.label}>
                    Montant encaissé (€)
                </label>
                {/* RG4 : clavier décimal du téléphone ; la frappe n'accepte
                    que des chiffres, une virgule (ou un point) et deux
                    décimales au plus */}
                <input
                    id="montant"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    className={styles.input}
                    value={montant}
                    onChange={(e) => {
                        if (estMontantEnCours(e.target.value)) {
                            setMontant(e.target.value);
                        }
                    }}
                />
            </div>

            <div className={styles.field}>
                <label htmlFor="mode" className={styles.label}>
                    Mode de paiement
                </label>
                <select
                    id="mode"
                    className={styles.input}
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                >
                    <option value="" disabled>
                        Choisir un mode
                    </option>
                    {saisie.modesPaiement.map((m) => (
                        <option key={m} value={m}>
                            {m}
                        </option>
                    ))}
                </select>
            </div>

            <div className={styles.field}>
                <label htmlFor="commentaire" className={styles.label}>
                    Commentaire (facultatif)
                </label>
                <textarea
                    id="commentaire"
                    rows={2}
                    className={styles.input}
                    value={commentaire}
                    onChange={(e) => setCommentaire(e.target.value)}
                />
            </div>

            {erreur && (
                <p className={styles.error} role="alert">
                    {erreur}
                </p>
            )}

            {/* Règle « Boutons d'un écran mobile » : le bouton principal en
                premier, pleine largeur ; « Annuler » (abandonner la saisie)
                dessous ; le groupe en bas de l'écran */}
            <div className={styles.actions}>
                <CTAButton type="submit" isLoading={isVerifying}>
                    Valider
                </CTAButton>
                <button
                    type="button"
                    className={styles.annuler}
                    onClick={onAnnuler}
                    disabled={isVerifying}
                >
                    Annuler
                </button>
            </div>
        </Form>
    );
}
