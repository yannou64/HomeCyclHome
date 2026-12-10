import type { PaginationMeta } from '../../../shared/types/pagination.types';
import type { CreneauJournee } from './planning.types';
import type { CouleurZone } from '../../../shared/utils/couleursZones';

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

// Actions que la fiche peut proposer (RG12), calculées par l'API selon le
// statut ; chacune ouvre un autre cas d'utilisation
export type ActionFiche =
    'modifier-statut' | 'creer-intervention' | 'cloturer' | 'decocher-cloture';

// Statuts proposés par « Modifier le statut » (US-01 « Choisir une
// transition permise 2.0 ») : calculés par l'API selon le statut actuel,
// avec ce que chacun exige
export type StatutPermis = {
    statut: InterventionStatut;
    motifObligatoire: boolean; // Annulée, Planifiée vers En conflit
    paiementRequis: boolean; // Réalisée
};

export type StatutsPermis = {
    // Renvoyé à l'enregistrement : le serveur refuse si le statut a changé
    statutActuel: InterventionStatut;
    statuts: StatutPermis[]; // jamais le statut actuel
};

// Paiement d'un passage en Réalisée (US-02 « Déclarer une intervention
// réalisée 2.0 »)
export type PaiementPayload = {
    montant: number; // montant encaissé, zéro accepté
    mode: string; // une valeur de modesPaiement
    dateEncaissement: string; // jour AAAA-MM-JJ, jamais futur
};

// Valeurs préremplies de la saisie, calculées par l'API (RG5)
export type SaisiePaiement = {
    montant: number; // paiement existant, sinon prix figé
    mode: string | null; // null sans paiement existant
    dateEncaissement: string; // paiement existant, sinon aujourd'hui (Paris)
    modesPaiement: string[];
};

// Corps d'une transition (US-04 « Appliquer et tracer la transition 2.0 »)
export type ModifierStatutPayload = {
    statutAttendu: InterventionStatut; // celui vu à l'ouverture (RG11)
    nouveauStatut: InterventionStatut;
    motif?: string;
    paiement?: PaiementPayload; // Réalisée seulement
};

// « Enregistrer » du dialogue « Contrôler le paiement » (cas d'utilisation
// « (Admin) Contrôler le paiement et clôturer une intervention 2.0 ») : le
// paiement, corrigé ou non (US-01), la case et la justification (US-02)
export type ControlePaiementPayload = {
    paiement: PaiementPayload; // toujours envoyé : le serveur compare
    cloturer: boolean;
    justification?: string; // exigée par le serveur en cas d'écart (RG8)
};

export type ControlePaiement = {
    paiementCorrige: boolean; // false : rien n'avait changé
    cloturee: boolean;
};

// Fiche d'une intervention (US-02 « Consulter la fiche d'une intervention
// 2.0 ») : les quatre blocs de RG10, et ce que l'API a décidé pour l'écran
export type AdminInterventionDetail = {
    id: string;
    statut: InterventionStatut;
    cloturee: boolean;
    dateCloture: string | null; // instant ; null tant que non clôturée (RG10)
    dateReservation: string; // instant de la réservation (RG10, écart W1)
    dateDebut: string;
    dureeMinutes: number;
    // Bloc client
    client: { prenom: string; nom: string; telephone: string; email: string };
    forfaitNom: string;
    cycle: { libelle: string; marque: string; type: string };
    commentaireClient: string | null;
    photosClient: { id: string; url: string }[];
    // Jointes par le technicien, affichées près du commentaire (écart W2)
    photosTechnicien: { id: string; url: string }[];
    // Bloc planning
    planning: {
        // Couleur et état : le nom s'affiche par couleurAffichee (écart W4)
        zone: {
            id: string;
            nom: string;
            couleur: CouleurZone;
            isActive: boolean;
        } | null;
        adresse: {
            numero: string | null;
            rue: string;
            codePostal: string;
            ville: string;
            latitude: number;
            longitude: number;
        };
        technicien: { id: string; prenom: string; nom: string };
        plusDeCreneau: boolean; // RG11
        // Le seul bloc de l'intervention ; null sans créneau
        journee: {
            date: string; // 'AAAA-MM-JJ'
            creneaux: CreneauJournee[];
        } | null;
    };
    // Bloc paiement
    prixFige: number;
    paiement: {
        montantEncaisse: number;
        dateEncaissement: string;
        modePaiement: string;
    } | null; // null : rien déclaré
    ecartMontant: boolean; // RG5
    // Commentaire partagé, en entier, le plus récent en tête
    commentairePartage: string | null;
    actions: ActionFiche[];
};

export type CommentairePartage = { commentairePartage: string };
