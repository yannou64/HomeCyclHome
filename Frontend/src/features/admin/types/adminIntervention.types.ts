import type { PaginationMeta } from '../../../shared/types/pagination.types';

// Les quatre statuts d'une intervention V2. Il n'existe pas de statut
// « Clôturé » : la clôture est portée par `cloturee`.
export type InterventionStatut =
    'Planifiee' | 'Realisee' | 'Annulee' | 'EnConflit';

// Les quatre onglets de la supervision, tels que l'API les attend
export type OngletInterventions =
    'conflits' | 'planifies' | 'a-cloturer' | 'toutes';

// Une ligne d'onglet : toutes les colonnes des quatre onglets, l'écran choisit
export type AdminInterventionListItem = {
    id: string;
    statut: InterventionStatut;
    cloturee: boolean;
    dateDebut: string;
    client: { prenom: string; nom: string; telephone: string };
    adresse: {
        numero: string | null;
        rue: string;
        codePostal: string;
        ville: string;
    };
    forfaitNom: string;
    technicien: { id: string; prenom: string; nom: string };
    zone: { id: string; nom: string } | null; // null : plus de créneau
    paiement: { montantEncaisse: number; dateEncaissement: string } | null;
};

export type CompteursInterventions = {
    conflits: number;
    planifies: number;
    aCloturer: number;
};

// Filtres de l'onglet « Toutes » ; un filtre absent ne filtre pas
export type FiltresInterventions = {
    statut?: InterventionStatut;
    technicienId?: string;
    zoneId?: string;
    du?: string; // 'AAAA-MM-JJ', inclus
    au?: string; // 'AAAA-MM-JJ', inclus
};

export type GetAdminInterventionsParams = FiltresInterventions & {
    onglet: OngletInterventions;
    page: number;
};

export type PaginatedAdminInterventions = {
    data: AdminInterventionListItem[];
    meta: PaginationMeta;
};

// Fiche de la V1, provisoire : refondue par l'US-02 « Consulter la fiche
// d'une intervention 2.0 ».
export type AdminInterventionDetail = {
    id: string;
    statut: InterventionStatut;
    dateDebut: string;
    forfaitNom: string;
    zone: { id: string; nom: string } | null;
    technicien: { id: string; prenom: string; nom: string } | null;
    dateCreation: string;
    dateFin: string | null;
    dureeMinutesSnapshot: number;
    commentaire: string | null;
    client: {
        id: string;
        prenom: string;
        nom: string;
        email: string;
        telephone: string;
    };
    adresse: {
        numero: string | null;
        rue: string;
        codePostal: string;
        ville: string;
    };
    cycle: {
        libelle: string;
        marque: string;
        type: string;
    };
    photosClient: { id: string; urlS3: string }[];
    photosTechnicien: { id: string; urlS3: string }[];
};
