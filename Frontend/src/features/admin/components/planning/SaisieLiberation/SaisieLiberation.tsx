import { formaterHeure, HEURES_PROPOSEES } from '../../../utils/blocsHoraires';
import styles from './SaisieLiberation.module.scss';

/** Champs de la plage à libérer ; une heure vide tant qu'elle n'est pas choisie. */
export type ValeursLiberation = {
    dateDebut: string;
    heureDebut: number | null;
    aPartirDeCeMoment: boolean;
    dateFin: string;
    heureFin: number | null;
};

interface SaisieLiberationProps {
    valeurs: ValeursLiberation;
    onChange: (valeurs: ValeursLiberation) => void;
    aujourdHui: string; // 'AAAA-MM-JJ', calculé par l'API (CA04)
    disabled?: boolean;
}

/**
 * Plage à libérer (US-01 « Définir la plage à libérer 2.0 ») : le début (date
 * et heure), la case « supprimer tous les créneaux à partir de ce moment »,
 * puis la fin (date et heure), masquée quand la case est cochée (CA06).
 *
 * Les heures se choisissent dans une liste au pas de 30 minutes, de 7h00 à
 * 20h00 (choix de Yannick du 08/12/2026). Les bornes `min` des dates sont un
 * confort : le serveur refait tous les contrôles (RG2, RG3, RG6).
 */
export function SaisieLiberation({
    valeurs,
    onChange,
    aujourdHui,
    disabled,
}: SaisieLiberationProps) {
    const changer = (partiel: Partial<ValeursLiberation>) =>
        onChange({ ...valeurs, ...partiel });

    // Une liste d'heures, partagée par le début et la fin
    const choixHeure = (
        libelle: string,
        valeur: number | null,
        surChoix: (heure: number | null) => void,
    ) => (
        <label className={styles.champ}>
            <span className={styles.sousLabel}>{libelle}</span>
            <select
                className={styles.input}
                value={valeur ?? ''}
                onChange={(e) =>
                    surChoix(
                        e.target.value === '' ? null : Number(e.target.value),
                    )
                }
            >
                <option value="">—</option>
                {HEURES_PROPOSEES.map((m) => (
                    <option key={m} value={m}>
                        {formaterHeure(m)}
                    </option>
                ))}
            </select>
        </label>
    );

    return (
        <fieldset className={styles.saisie} disabled={disabled}>
            <legend className={styles.label}>Plage à libérer</legend>

            <div className={styles.ligne}>
                <label className={styles.champ}>
                    <span className={styles.sousLabel}>Début, le</span>
                    <input
                        type="date"
                        className={styles.input}
                        value={valeurs.dateDebut}
                        min={aujourdHui} // jamais dans le passé (RG2)
                        onChange={(e) => changer({ dateDebut: e.target.value })}
                    />
                </label>
                {choixHeure('à', valeurs.heureDebut, (heureDebut) =>
                    changer({ heureDebut }),
                )}
            </div>

            {/* Interrupteur (choix de Yannick du 08/12/2026) : une case à
                cocher native, dessinée en SCSS ; `role="switch"` la fait
                annoncer « activé / désactivé » par un lecteur d'écran, et
                elle reste utilisable au clavier (espace) */}
            <label className={styles.interrupteur}>
                <input
                    type="checkbox"
                    role="switch"
                    className={styles.bascule}
                    checked={valeurs.aPartirDeCeMoment}
                    onChange={(e) =>
                        changer({ aPartirDeCeMoment: e.target.checked })
                    }
                />
                <span>Supprimer tous les créneaux à partir de ce moment</span>
            </label>

            {/* CA06 : la fin disparaît quand la case est cochée ; ses valeurs
                sont gardées pour le cas où l'admin la décoche, mais ne sont
                pas envoyées (RG5) */}
            {!valeurs.aPartirDeCeMoment && (
                <div className={styles.ligne}>
                    <label className={styles.champ}>
                        <span className={styles.sousLabel}>Fin, le</span>
                        <input
                            type="date"
                            className={styles.input}
                            value={valeurs.dateFin}
                            min={valeurs.dateDebut || aujourdHui}
                            onChange={(e) =>
                                changer({ dateFin: e.target.value })
                            }
                        />
                    </label>
                    {choixHeure('à', valeurs.heureFin, (heureFin) =>
                        changer({ heureFin }),
                    )}
                </div>
            )}
        </fieldset>
    );
}
