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
import { CreationIntervention } from '../CreationIntervention/CreationIntervention';
import type {
    CompteursInterventions,
    FiltresInterventions,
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

interface AdminInterventionsSectionProps {
    // Onglet ouvert à l'arrivée : Conflits par défaut, ou celui de l'alerte
    // cliquée sur le tableau de bord (« Ouvrir la page de traitement d'une
    // alerte 2.0 », RG3, RG7)
    ongletInitial?: OngletInterventions;
    // Filtres de « Toutes » à l'arrivée : la période du mois, et un statut,
    // quand on vient d'une card de l'activité du mois (RG17 du tableau de bord)
    filtresInitiaux?: FiltresInterventions;
}

/**
 * Supervision des interventions (US-01 « Consulter les interventions par
 * onglet 2.0 ») : quatre onglets avec leurs compteurs, la liste de l'onglet
 * courant, et les filtres pour « Toutes ».
 */
export function AdminInterventionsSection({
    ongletInitial,
    filtresInitiaux,
}: AdminInterventionsSectionProps) {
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
    } = useAdminInterventions(ongletInitial, filtresInitiaux);

    // Fiche ouverte (US-02) : null = la liste. Même navigation que la page
    // d'un technicien dans la section Planning : un état, pas une route
    const [ficheId, setFicheId] = useState<string | null>(null);
    // Création d'une intervention pour un client (« (Admin) Créer une
    // intervention pour un client 2.0 ») : null = pas de création en cours ;
    // `depuisId` = l'intervention en conflit d'où elle part, ou null depuis
    // cet onglet. Même navigation par état que la fiche.
    const [creation, setCreation] = useState<{
        depuisId: string | null;
    } | null>(null);
    // Après une création (RG15) : le rappel sur la fiche de l'intervention
    // en conflit, ou la confirmation au-dessus des onglets
    const [rappelFiche, setRappelFiche] = useState<string | null>(null);
    const [confirmation, setConfirmation] = useState<string | null>(null);
    const { zones, techniciens, loadError } = useAdminInterventionFilters();

    // Radix renvoie la valeur en texte : on retrouve l'onglet correspondant
    // plutôt que de forcer le type
    const changerOnglet = (valeur: string) => {
        const choisi = ONGLETS.find((o) => o.valeur === valeur);
        if (choisi) setOnglet(choisi.valeur);
    };

    if (creation) {
        return (
            <CreationIntervention
                key={creation.depuisId ?? 'nouvelle'}
                depuisId={creation.depuisId}
                // « Annuler » (et « ← Retour » à la première étape) : vers
                // l'écran parent, la fiche d'origine ou la liste
                onRetour={() => {
                    setCreation(null);
                    setFicheId(creation.depuisId);
                }}
                onCree={() => {
                    setCreation(null);
                    if (creation.depuisId) {
                        // CA20 : retour sur la fiche de l'ancienne, restée
                        // En conflit (CA18), avec le rappel de l'annuler
                        setFicheId(creation.depuisId);
                        setRappelFiche(
                            "Nouvelle intervention créée. Pensez à l'annuler.",
                        );
                    } else {
                        // CA20 : sinon, retour à l'onglet Interventions, relu
                        setFicheId(null);
                        setConfirmation('L’intervention est créée.');
                        recharger();
                    }
                }}
            />
        );
    }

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
                    setRappelFiche(null);
                    recharger();
                }}
                rappel={rappelFiche}
                // « Créer une nouvelle intervention » d'une intervention en
                // conflit : le formulaire prérempli (RG3)
                onCreerIntervention={() => {
                    setRappelFiche(null);
                    setCreation({ depuisId: ficheId });
                }}
            />
        );
    }

    return (
        <div className={styles.wrapper}>
            {/* Titre à gauche, « Créer une intervention » à droite, au-dessus
                des onglets (choix de Yannick du 10/12/2026) */}
            <div className={styles.entete}>
                <h2 className={styles.title}>Interventions</h2>
                <button
                    type="button"
                    className={styles.boutonCreer}
                    onClick={() => {
                        setConfirmation(null);
                        setCreation({ depuisId: null });
                    }}
                >
                    Créer une intervention
                </button>
            </div>

            {confirmation && (
                <p className={styles.confirmation} role="status">
                    {confirmation}
                </p>
            )}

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
