import { useState } from 'react';
import {
    Tabs,
    TabsList,
    TabsTrigger,
} from '../../../../../shared/components/ui/tabs';
import { useAdminInterventions } from '../../../hooks/useAdminInterventions';
import { useAdminInterventionFilters } from '../../../hooks/useAdminInterventionFilters';
import { AdminInterventionsList } from '../AdminInterventionsList/AdminInterventionsList';
import { AdminInterventionsFilterBar } from '../AdminInterventionsFilterBar/AdminInterventionsFilterBar';
import { FicheIntervention } from '../FicheIntervention/FicheIntervention';
import type {
    CompteursInterventions,
    OngletInterventions,
} from '../../../types/adminIntervention.types';
import styles from './AdminInterventionsSection.module.scss';

// Les quatre onglets, dans l'ordre de RG2. `compteur` désigne le chiffre
// affiché à côté du libellé ; Toutes n'en a pas.
const ONGLETS: {
    valeur: OngletInterventions;
    libelle: string;
    compteur?: keyof CompteursInterventions;
}[] = [
    { valeur: 'conflits', libelle: 'Conflits', compteur: 'conflits' },
    { valeur: 'planifies', libelle: 'Planifiés', compteur: 'planifies' },
    { valeur: 'a-cloturer', libelle: 'À clôturer', compteur: 'aCloturer' },
    { valeur: 'toutes', libelle: 'Toutes' },
];

/**
 * Supervision des interventions (US-01 « Consulter les interventions par
 * onglet 2.0 ») : quatre onglets avec leurs compteurs, la liste de l'onglet
 * courant, et les filtres pour « Toutes ».
 */
export function AdminInterventionsSection() {
    const {
        interventions,
        meta,
        isLoading,
        error,
        compteurs,
        onglet,
        setOnglet,
        filtres,
        setFiltres,
        setPage,
        recharger,
    } = useAdminInterventions();

    // Fiche ouverte (US-02) : null = la liste. Même navigation que la page
    // d'un technicien dans la section Planning : un état, pas une route
    const [ficheId, setFicheId] = useState<string | null>(null);
    const { zones, techniciens, loadError } = useAdminInterventionFilters();

    // Radix renvoie la valeur en texte : on retrouve l'onglet correspondant
    // plutôt que de forcer le type
    const changerOnglet = (valeur: string) => {
        const choisi = ONGLETS.find((o) => o.valeur === valeur);
        if (choisi) setOnglet(choisi.valeur);
    };

    if (ficheId) {
        return (
            <FicheIntervention
                // key : une autre intervention remonte la fiche
                key={ficheId}
                interventionId={ficheId}
                // L'onglet, ses filtres et sa page sont gardés : le hook de
                // la liste reste monté dans cette section. Ses données, elles,
                // sont relues : la fiche a pu changer le statut (onglets et
                // compteurs)
                onRetour={() => {
                    setFicheId(null);
                    recharger();
                }}
            />
        );
    }

    return (
        <div className={styles.wrapper}>
            <h2 className={styles.title}>Interventions</h2>

            <Tabs
                value={onglet}
                onValueChange={changerOnglet}
                className={styles.tabs}
            >
                <TabsList className={styles.tabsList}>
                    {ONGLETS.map((o) => (
                        <TabsTrigger
                            key={o.valeur}
                            value={o.valeur}
                            className={styles.tabsTrigger}
                        >
                            {o.libelle}
                            {o.compteur && (
                                <span
                                    className={`${styles.compteur} ${styles[`compteur-${o.valeur}`]}`}
                                >
                                    {compteurs[o.compteur]}
                                </span>
                            )}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>

            {/* Un seul contenu : la liste suit l'onglet courant */}
            {onglet === 'toutes' && (
                <>
                    {loadError && <p className={styles.error}>{loadError}</p>}
                    <AdminInterventionsFilterBar
                        zones={zones}
                        techniciens={techniciens}
                        filtres={filtres}
                        onChange={setFiltres}
                    />
                </>
            )}

            <AdminInterventionsList
                onglet={onglet}
                interventions={interventions}
                isLoading={isLoading}
                error={error}
                meta={meta}
                onPageChange={setPage}
                onRowClick={setFicheId}
            />
        </div>
    );
}
