import type { PaiementSaisi } from '../../../hooks/useFormulaireStatut';
import styles from './SaisiePaiement.module.scss';

interface SaisiePaiementProps {
    valeur: PaiementSaisi; // préremplie par l'API (RG5), puis saisie
    modesPaiement: string[];
    disabled: boolean;
    onChange: (valeur: PaiementSaisi) => void;
}

/**
 * Champs du paiement d'un passage en Réalisée (US-02 « Déclarer une
 * intervention réalisée 2.0 ») : montant encaissé, mode et date
 * d'encaissement. Composant contrôlé : la valeur vient du formulaire
 * « Modifier le statut », qui reçoit chaque modification.
 */
export function SaisiePaiement({
    valeur,
    modesPaiement,
    disabled,
    onChange,
}: SaisiePaiementProps) {
    // Un champ modifié, les autres inchangés
    const changer = (champ: keyof PaiementSaisi, texte: string) =>
        onChange({ ...valeur, [champ]: texte });

    return (
        <fieldset className={styles.paiement} disabled={disabled}>
            <legend className={styles.legende}>Paiement</legend>

            <div className={styles.field}>
                <label className={styles.label} htmlFor="montant">
                    Montant encaissé (€)
                </label>
                {/* Zéro accepté, jamais négatif ; un montant différent du
                    prix figé est accepté et signalé sur la fiche (RG5) */}
                <input
                    id="montant"
                    type="number"
                    min={0}
                    step={0.01}
                    className={styles.input}
                    value={valeur.montant}
                    onChange={(e) => changer('montant', e.target.value)}
                />
            </div>

            <div className={styles.field}>
                <label className={styles.label} htmlFor="mode">
                    Mode de paiement
                </label>
                <select
                    id="mode"
                    className={styles.input}
                    value={valeur.mode}
                    onChange={(e) => changer('mode', e.target.value)}
                >
                    <option value="" disabled>
                        Choisir un mode
                    </option>
                    {modesPaiement.map((m) => (
                        <option key={m} value={m}>
                            {m}
                        </option>
                    ))}
                </select>
            </div>

            <div className={styles.field}>
                <label className={styles.label} htmlFor="dateEncaissement">
                    Date d&apos;encaissement
                </label>
                {/* Passée acceptée (régularisation), jamais future :
                    contrôlé par le serveur, à Paris */}
                <input
                    id="dateEncaissement"
                    type="date"
                    className={styles.input}
                    value={valeur.dateEncaissement}
                    onChange={(e) =>
                        changer('dateEncaissement', e.target.value)
                    }
                />
            </div>
        </fieldset>
    );
}
