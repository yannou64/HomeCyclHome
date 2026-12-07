import type { AdminUser } from '../../../types/admin.types';
import type { Zone } from '../../../types/zones.types';
import type {
    FiltresInterventions,
    InterventionStatut,
} from '../../../types/adminIntervention.types';
import {
    libelleStatut,
    STATUTS_FILTRABLES,
} from '../../../utils/interventionStatut';
import styles from './AdminInterventionsFilterBar.module.scss';

interface AdminInterventionsFilterBarProps {
    zones: Zone[];
    techniciens: AdminUser[];
    filtres: FiltresInterventions;
    onChange: (filtres: FiltresInterventions) => void;
}

/**
 * Filtres de l'onglet « Toutes » (RG9) : statut, technicien, zone et période.
 * Ils se combinent : chaque changement renvoie l'ensemble des filtres, un
 * champ vidé redevient « pas de filtre » (undefined).
 */
export function AdminInterventionsFilterBar({
    zones,
    techniciens,
    filtres,
    onChange,
}: AdminInterventionsFilterBarProps) {
    // Remplace un seul filtre ; '' (option « Tous », date effacée) le retire
    const changer = (cle: keyof FiltresInterventions, valeur: string) =>
        onChange({ ...filtres, [cle]: valeur || undefined });

    return (
        <div className={styles.filters}>
            <select
                className={styles.select}
                value={filtres.statut ?? ''}
                onChange={(e) =>
                    changer('statut', e.target.value as InterventionStatut)
                }
                aria-label="Filtrer par statut"
            >
                <option value="">Tous les statuts</option>
                {STATUTS_FILTRABLES.map((s) => (
                    <option key={s} value={s}>
                        {libelleStatut(s)}
                    </option>
                ))}
            </select>

            <select
                className={styles.select}
                value={filtres.technicienId ?? ''}
                onChange={(e) => changer('technicienId', e.target.value)}
                aria-label="Filtrer par technicien"
            >
                <option value="">Tous les techniciens</option>
                {techniciens.map((t) => (
                    <option key={t.id} value={t.id}>
                        {t.prenom} {t.nom}
                    </option>
                ))}
            </select>

            <select
                className={styles.select}
                value={filtres.zoneId ?? ''}
                onChange={(e) => changer('zoneId', e.target.value)}
                aria-label="Filtrer par zone"
            >
                <option value="">Toutes les zones</option>
                {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                        {z.nomZone}
                    </option>
                ))}
            </select>

            {/* Période, bornes incluses : le champ date renvoie AAAA-MM-JJ */}
            <label className={styles.date}>
                Du
                <input
                    type="date"
                    className={styles.select}
                    value={filtres.du ?? ''}
                    max={filtres.au}
                    onChange={(e) => changer('du', e.target.value)}
                />
            </label>
            <label className={styles.date}>
                Au
                <input
                    type="date"
                    className={styles.select}
                    value={filtres.au ?? ''}
                    min={filtres.du}
                    onChange={(e) => changer('au', e.target.value)}
                />
            </label>
        </div>
    );
}
