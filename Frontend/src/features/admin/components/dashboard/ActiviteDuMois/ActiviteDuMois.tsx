import { useActiviteMois } from '../../../hooks/useActiviteMois';
import type {
    FiltresInterventions,
    InterventionStatut,
} from '../../../types/adminIntervention.types';
import type { ActiviteMois } from '../../../types/dashboard.types';
import { HistogrammeMois } from '../HistogrammeMois/HistogrammeMois';
import { ThemeTableauDeBord } from '../ThemeTableauDeBord/ThemeTableauDeBord';
import styles from './ActiviteDuMois.module.scss';

interface ActiviteDuMoisProps {
    // Clic sur Total, Planifiées ou Annulées : l'onglet Toutes, filtré sur la
    // période du mois et, au besoin, sur le statut (RG17)
    onOuvrirToutes: (filtres: FiltresInterventions) => void;
}

// Les quatre compteurs du mois (RG14), dans la colonne de gauche. Clôturées
// n'ouvre rien : le filtre de statut ne distingue pas la clôture (RG17).
const COMPTEURS: {
    cle: keyof ActiviteMois['activite'];
    libelle: string;
    cliquable: boolean;
    statut?: InterventionStatut; // filtre ajouté à la période du mois
}[] = [
    { cle: 'total', libelle: 'Total', cliquable: true },
    {
        cle: 'planifiees',
        libelle: 'Planifiées',
        cliquable: true,
        statut: 'Planifiee',
    },
    { cle: 'cloturees', libelle: 'Clôturées', cliquable: false },
    {
        cle: 'annulees',
        libelle: 'Annulées',
        cliquable: true,
        statut: 'Annulee',
    },
];

// Montant en euros, à la française : « 1 234,50 € »
const enEuros = (montant: number) =>
    montant.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

/**
 * « Activité de décembre 2026 », à partir du premier jour du mois renvoyé
 * par l'API ; « Activité du mois » tant qu'il manque. Élision devant une
 * voyelle : « Activité d'avril », « d'août », « d'octobre ».
 */
function titreDuMois(du: string | undefined): string {
    if (!du) return 'Activité du mois';
    // Midi UTC, lu en UTC : le jour ne peut pas glisser d'un fuseau à l'autre
    const mois = new Date(`${du}T12:00:00Z`).toLocaleDateString('fr-FR', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    });
    return /^[aeiou]/.test(mois) ? `Activité d'${mois}` : `Activité de ${mois}`;
}

/**
 * Premier thème du tableau de bord : l'activité du mois et son chiffre
 * d'affaires, en un seul bloc (US-03 « Afficher l'activité et le chiffre
 * d'affaires du mois 2.0 », disposition de l'écart E13). Les compteurs en
 * colonne à gauche, l'histogramme à droite, le chiffre d'affaires dessous,
 * aligné à droite. Tout est calculé par l'API ; ce composant affiche et
 * choisit la destination des clics (RG17). Le chiffre d'affaires (aucune
 * page source) et l'histogramme ne s'ouvrent pas.
 */
export function ActiviteDuMois({ onOuvrirToutes }: ActiviteDuMoisProps) {
    const { activite, error } = useActiviteMois();

    // La liste ouverte reprend la période renvoyée par l'API : un compteur et
    // sa liste donnent le même nombre (RG10). Rien ne s'ouvre avant la réponse.
    const ouvrir = (statut?: InterventionStatut) => () => {
        if (!activite) return;
        onOuvrirToutes(statut ? { ...activite.mois, statut } : activite.mois);
    };

    // Avant la réponse ou après une erreur : un tiret, jamais un zéro trompeur
    const montant = (cle: keyof ActiviteMois['chiffreAffaires']) =>
        activite ? enEuros(activite.chiffreAffaires[cle]) : '—';

    return (
        <ThemeTableauDeBord titre={titreDuMois(activite?.mois.du)}>
            <div className={styles.bloc}>
                {error && <p className={styles.erreur}>{error}</p>}

                <div className={styles.disposition}>
                    <ul className={styles.compteurs}>
                        {COMPTEURS.map((c) => {
                            const contenu = (
                                <>
                                    <span className={styles.libelle}>
                                        {c.libelle}
                                    </span>
                                    <span className={styles.valeur}>
                                        {activite?.activite[c.cle] ?? '—'}
                                    </span>
                                </>
                            );
                            return (
                                <li key={c.cle}>
                                    {c.cliquable ? (
                                        <button
                                            type="button"
                                            className={`${styles.compteur} ${styles.cliquable}`}
                                            onClick={ouvrir(c.statut)}
                                        >
                                            {contenu}
                                        </button>
                                    ) : (
                                        <span className={styles.compteur}>
                                            {contenu}
                                        </span>
                                    )}
                                </li>
                            );
                        })}
                    </ul>

                    <div className={styles.graphique}>
                        {activite && (
                            <HistogrammeMois jours={activite.histogramme} />
                        )}

                        {/* Chiffre d'affaires TTC (RG15) : jamais cliqué */}
                        <dl className={styles.chiffreAffaires}>
                            <div className={styles.montant}>
                                <dt className={styles.libelle}>Réel TTC</dt>
                                <dd className={styles.valeurMontant}>
                                    {montant('reel')}
                                </dd>
                            </div>
                            <div className={styles.montant}>
                                <dt className={styles.libelle}>
                                    Prévisionnel TTC
                                </dt>
                                <dd className={styles.valeurMontant}>
                                    {montant('previsionnel')}
                                </dd>
                            </div>
                        </dl>
                    </div>
                </div>
            </div>
        </ThemeTableauDeBord>
    );
}
