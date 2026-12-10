import { useCallback, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { adminInterventionsService } from '../services/adminInterventionsService';
import type {
    CompteursInterventions,
    FiltresInterventions,
    OngletInterventions,
    PaginatedAdminInterventions,
} from '../types/adminIntervention.types';

// Page vide affichée avant la première réponse
const PAGE_VIDE: PaginatedAdminInterventions = {
    data: [],
    meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
};

const COMPTEURS_VIDES: CompteursInterventions = {
    conflits: 0,
    planifies: 0,
    aCloturer: 0,
};

// Chargeur stable, défini hors du hook ; relu au retour de la fiche
const chargerCompteurs = () => adminInterventionsService.getCompteurs();

/**
 * Onglets de la supervision (US-01 « Consulter les interventions par onglet
 * 2.0 ») : l'onglet courant, sa page, les filtres de « Toutes » et les
 * compteurs. Le tri, les filtres et la pagination sont faits par l'API.
 *
 * @param ongletInitial onglet sélectionné à l'ouverture : Conflits par
 *   défaut (RG2), À clôturer quand on vient de cette alerte du tableau de
 *   bord (« Ouvrir la page de traitement d'une alerte 2.0 », RG7)
 */
export function useAdminInterventions(
    ongletInitial: OngletInterventions = 'conflits',
) {
    // Lu au premier rendu seulement : ensuite, l'onglet suit les clics
    const [onglet, setOngletState] =
        useState<OngletInterventions>(ongletInitial);
    const [filtres, setFiltresState] = useState<FiltresInterventions>({});
    const [page, setPage] = useState(1);

    // Le chargeur dépend de l'onglet, des filtres et de la page : useCallback
    // ne le recrée que lorsqu'ils changent, ce qui relance le chargement.
    // Les filtres ne sont envoyés que pour « Toutes » (RG9).
    const chargerListe = useCallback(
        () =>
            adminInterventionsService.getInterventions({
                onglet,
                page,
                ...(onglet === 'toutes' ? filtres : {}),
            }),
        [onglet, filtres, page],
    );
    const {
        data,
        isLoading,
        error,
        reload: rechargerListe,
    } = useAsyncData(
        chargerListe,
        PAGE_VIDE,
        'Impossible de charger les interventions.',
    );
    const { data: compteurs, reload: rechargerCompteurs } = useAsyncData(
        chargerCompteurs,
        COMPTEURS_VIDES,
        'Impossible de charger les compteurs.',
    );

    // Changer d'onglet ou de filtre ramène à la première page
    const setOnglet = (o: OngletInterventions) => {
        setOngletState(o);
        setPage(1);
    };
    const setFiltres = (f: FiltresInterventions) => {
        setFiltresState(f);
        setPage(1);
    };

    return {
        interventions: data.data,
        meta: data.meta,
        isLoading,
        error,
        compteurs,
        onglet,
        setOnglet,
        filtres,
        setFiltres,
        setPage,
        // Au retour de la fiche : la liste et les compteurs ont pu changer
        // (statut modifié), alors que ce hook est resté monté
        recharger: () => {
            rechargerListe();
            rechargerCompteurs();
        },
    };
}
