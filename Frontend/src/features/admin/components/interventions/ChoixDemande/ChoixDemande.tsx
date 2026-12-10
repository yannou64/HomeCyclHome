import type {
    AdresseClientCreation,
    DonneesClientCreation,
    ForfaitCreation,
} from '../../../types/creationIntervention.types';
import styles from './ChoixDemande.module.scss';

// Ce que l'admin choisit pour le client : '' = rien de choisi
export type ValeursDemande = {
    adresseId: string;
    cycleId: string;
    forfaitId: string;
    commentaire: string;
};

interface ChoixDemandeProps {
    donnees: DonneesClientCreation; // listes du seul client choisi (RG4)
    forfaits: ForfaitCreation[]; // actifs et tarifés (CA13)
    valeurs: ValeursDemande;
    onChange: (valeurs: ValeursDemande) => void;
    disabled?: boolean;
}

const libelleAdresse = (a: AdresseClientCreation) =>
    `${a.titre ? `${a.titre} — ` : ''}${a.numero ? `${a.numero} ` : ''}${a.rue}, ${a.codePostal} ${a.ville}`;

/**
 * Adresse, cycle et forfait de la demande, puis un commentaire facultatif.
 * Un client sans adresse ou sans cycle : un message, et rien d'autre (CA12) ;
 * ils ne se créent pas depuis ce formulaire.
 */
export function ChoixDemande({
    donnees,
    forfaits,
    valeurs,
    onChange,
    disabled,
}: ChoixDemandeProps) {
    const { adresses, cycles } = donnees;
    if (adresses.length === 0 || cycles.length === 0) {
        return (
            <p className={styles.bloquant} role="alert">
                Ce client n’a{' '}
                {adresses.length === 0 && cycles.length === 0
                    ? 'ni adresse ni cycle'
                    : adresses.length === 0
                      ? 'aucune adresse'
                      : 'aucun cycle'}{' '}
                enregistré : il doit l’ajouter depuis son compte avant qu’une
                intervention puisse lui être créée.
            </p>
        );
    }

    const modifier = (champ: keyof ValeursDemande, valeur: string) =>
        onChange({ ...valeurs, [champ]: valeur });

    return (
        <div className={styles.champs}>
            <label className={styles.champ}>
                <span className={styles.label}>Adresse</span>
                <select
                    className={styles.input}
                    value={valeurs.adresseId}
                    onChange={(e) => modifier('adresseId', e.target.value)}
                    disabled={disabled}
                >
                    <option value="">Choisir une adresse</option>
                    {adresses.map((a) => (
                        <option key={a.id} value={a.id}>
                            {libelleAdresse(a)}
                        </option>
                    ))}
                </select>
            </label>

            <label className={styles.champ}>
                <span className={styles.label}>Cycle</span>
                <select
                    className={styles.input}
                    value={valeurs.cycleId}
                    onChange={(e) => modifier('cycleId', e.target.value)}
                    disabled={disabled}
                >
                    <option value="">Choisir un cycle</option>
                    {cycles.map((c) => (
                        <option key={c.id} value={c.id}>
                            {c.libelle} ({c.marque} {c.type})
                        </option>
                    ))}
                </select>
            </label>

            <label className={styles.champ}>
                <span className={styles.label}>Forfait</span>
                <select
                    className={styles.input}
                    value={valeurs.forfaitId}
                    onChange={(e) => modifier('forfaitId', e.target.value)}
                    disabled={disabled}
                >
                    <option value="">Choisir un forfait</option>
                    {forfaits.map((f) => (
                        <option key={f.id} value={f.id}>
                            {f.nom} — {f.dureeMinutes} min
                            {f.prixActif !== null ? ` — ${f.prixActif} €` : ''}
                        </option>
                    ))}
                </select>
            </label>

            <label className={styles.champ}>
                <span className={styles.label}>Commentaire (facultatif)</span>
                <textarea
                    className={styles.input}
                    rows={3}
                    value={valeurs.commentaire}
                    onChange={(e) => modifier('commentaire', e.target.value)}
                    disabled={disabled}
                />
            </label>
        </div>
    );
}
