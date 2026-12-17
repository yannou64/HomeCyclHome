import type { StatutIntervention } from '../../../generated/prisma/enums';
import type { AdminInterventionListItemResponseDto } from '../dto/output/admin-intervention-list-item-response.dto';
import type { FicheIntervention } from '../dto/output/admin-intervention-detail-response.dto';
import type { CreneauPlanifie } from '../../../shared/domain/blocs';
import type { JourCalendaire } from '../../../shared/domain/jour-travail';
import type { EtatIntervention } from '../../../shared/domain/transitions-intervention';
import type { OngletInterventions } from '../dto/input/get-admin-interventions-query.dto';
import type { CompteursInterventionsResponseDto } from '../dto/output/compteurs-interventions-response.dto';
import type { ZoneInterventionTechnicienResponseDto } from '../dto/output/technicien-interventions-response.dto';
import type { ClientCreationResponseDto } from '../dto/output/client-creation-response.dto';
import type { DonneesClientCreationResponseDto } from '../dto/output/donnees-client-creation-response.dto';

// Jeton d'injection : l'interface disparaît à la compilation, Nest
// retrouve l'implémentation par ce nom (voir le module).
export const INTERVENTIONS_REPO = 'INTERVENTIONS_REPO';

/** Ce que l'admin demande : un onglet, une page et, pour « toutes », des filtres. */
export type GetAdminInterventionsParams = {
    onglet: OngletInterventions;
    page: number;
    statut?: StatutIntervention;
    technicienId?: string;
    zoneId?: string;
    du?: JourCalendaire; // période, bornes incluses, jours de Paris
    au?: JourCalendaire;
};

/**
 * Une intervention du mois, ce que le tableau de bord en lit pour l'activité
 * et le chiffre d'affaires (US-03 « Afficher l'activité et le chiffre
 * d'affaires du mois 2.0 »). Montants en euros.
 */
export type LigneActivite = {
    statut: StatutIntervention;
    datePrevue: Date;
    cloturee: boolean; // date de clôture renseignée
    prixFige: number; // prix du forfait à la réservation
    montantEncaisse: number | null; // null : aucun paiement déclaré
};

/** Ce que le repository reçoit en plus : la taille de page et l'instant présent. */
export type RechercheOnglet = GetAdminInterventionsParams & {
    taille: number;
    // Sépare les interventions à venir des passées (tri de « toutes », RG7)
    maintenant: Date;
};

// --- Réservation : ce que les gardes de RG2 et RG3 lisent, et rien d'autre ---

/** Zone demandée par le tunnel (RG2). */
export type ZoneReservation = { id: string; isActive: boolean };

/**
 * Forfait demandé par le tunnel (RG3). `prixActifId` est l'id du prix actif à
 * la date demandée, ou null s'il n'en a pas : c'est lui qui sera figé sur
 * l'intervention à la confirmation (RG24).
 */
export type ForfaitReservation = {
    id: string;
    dureeMinutes: number;
    isActif: boolean;
    prixActifId: string | null;
};

/** Intervention Planifiée du client : de quoi tester un chevauchement (RG20). */
export type InterventionPlanifiee = { datePrevue: Date; dureeMinutes: number };

/** Zone active et son tracé, pour déduire la zone d'une adresse (RG2). */
export type ZoneAvecTrace = {
    id: string;
    points: { latitude: number; longitude: number }[];
};

/** Adresse issue de l'autocomplétion, à créer ou retrouver (RG21). */
export type NouvelleAdresse = {
    numero: string | null;
    rue: string;
    codePostal: string;
    ville: string;
    latitude: number;
    longitude: number;
    googlePlaceId: string;
};

/**
 * Tout ce que la transaction de la confirmation écrit (RG23, RG24). Les ids
 * de créneaux viennent du bloc recalculé par le use case.
 */
export type ReservationBloc = {
    clientId: string;
    technicienId: string;
    prixId: string; // prix actif, figé (RG24)
    dureeMinutes: number; // durée du forfait, figée (RG24)
    datePrevue: Date; // début de l'intervention, figé (RG24)
    commentaire: string | null;
    // Cycle existant, ou à créer dans la transaction
    cycle:
        | { cycleId: string }
        | {
              nouveau: {
                  marqueId: string;
                  typeCycleId: string;
                  libelle: string;
              };
          };
    // Adresse enregistrée, ou à créer / retrouver dans la transaction
    adresse: { adresseId: string } | { nouvelle: NouvelleAdresse };
    creneauxIntervention: string[]; // à passer Intervention réservée
    deplacements: string[]; // les deux déplacements, posés ou à poser
    // Création par l'admin (RG13 de « Créer une intervention pour un
    // client ») : entrées déjà formatées, écrites dans la même transaction,
    // dans le commentaire partagé de la nouvelle intervention et, depuis un
    // conflit, dans celui de l'ancienne
    traces?: {
        nouvelle: string;
        ancienne?: { interventionId: string; entree: string };
    };
};

export type ResultatReservation =
    { ok: true; interventionId: string } | { ok: false }; // un créneau n'était plus dans l'état attendu

/**
 * Intervention telle que le repository la lit pour son client (US-01 de
 * « Suivre et annuler »). Statut brut et début en Date : le use case calcule
 * le statut client, la fin arrondie et l'ordre.
 */
export type InterventionClient = {
    id: string;
    statut: StatutIntervention;
    debut: Date;
    dureeMinutes: number; // durée figée
    forfait: string;
    prix: number; // prix figé
    cycle: string; // libellé donné par le client
    adresse: {
        numero: string | null;
        rue: string;
        codePostal: string;
        ville: string;
    };
    technicienPrenom: string;
};

/** Détail : le client propriétaire, son commentaire et ses seules photos. */
export type DetailInterventionClient = InterventionClient & {
    clientId: string;
    commentaire: string | null;
    photos: { id: string; url: string }[]; // contexte « client » seulement
};

/**
 * Ce que le tableau des transitions lit d'une intervention (« (Admin)
 * Modifier le statut d'une intervention 2.0 », RG2, RG3, RG6).
 */
export type EtatTransition = EtatIntervention;

/** Ce que devient le bloc d'une intervention qui change de statut. */
export type SortDuBloc = 'conserve' | 'libere' | 'supprime';

/** Tout ce que la transaction d'une transition écrit (RG10, RG11). */
export type TransitionAAppliquer = {
    interventionId: string;
    statutAttendu: StatutIntervention; // vu par l'admin à l'ouverture
    nouveauStatut: StatutIntervention;
    // En conflit vers Planifiée ou Réalisée : des créneaux doivent rester,
    // revérifiés sous verrou (écart E7 du 08/12/2026)
    exigerCreneaux: boolean;
    // Sort des créneaux du bloc, sauf un déplacement partagé, toujours
    // gardé : `libere` (Annulée par l'admin, RG8 : ils redeviennent
    // Libres), `supprime` (annulation par le technicien, RG8 de « Annuler
    // une intervention ou signaler un problème » : supprimés, y compris
    // ceux déjà passés) ou `conserve` (rien ne change)
    bloc: SortDuBloc;
    // Réalisée : le paiement à écrire, ou à remplacer s'il existe (RG5)
    paiement?: PaiementAEcrire;
    entreeCommentaire: string; // trace déjà formatée
};

/** Paiement d'un passage en Réalisée, validé par le use case. */
export type PaiementAEcrire = {
    montant: number; // montant encaissé
    mode: string; // une valeur de MODES_PAIEMENT
    date: Date; // date d'encaissement : le jour saisi, minuit à Paris
};

/** Ce que la saisie du paiement lit : le prix figé et le paiement existant. */
export type SaisiePaiementLue = {
    prixFige: number;
    paiement: PaiementAEcrire | null;
};

/**
 * Ce que le contrôle du paiement par l'admin lit (« (Admin) Contrôler le
 * paiement et clôturer une intervention 2.0 ») : le statut et la clôture
 * pour les refus (RG3, RG5), le prix figé et le paiement pour comparer.
 */
export type EtatControle = SaisiePaiementLue & {
    statut: EtatIntervention['statut'];
    cloturee: boolean; // date de clôture renseignée
};

/** Tout ce que la transaction de la correction écrit (RG13 : tout ou rien). */
export type ControleAEnregistrer = {
    interventionId: string;
    // Le paiement tel que le serveur l'a lu : il n'est remplacé que s'il
    // vaut encore exactement cela (écriture conditionnelle, RG13)
    paiementLu: PaiementAEcrire | null;
    // Le paiement corrigé (RG4) ; null s'il est inchangé : rien à réécrire
    paiement: PaiementAEcrire | null;
    // La trace, déjà mise en forme : tous les champs modifiés en une seule
    // entrée (RG6, écart du 09/12/2026)
    entreeCommentaire: string;
};

/**
 * Tout ce que la transaction du bouton « Clôturer » écrit (RG7, RG8, RG12,
 * RG13 : tout ou rien). La clôture est un geste distinct de la correction
 * depuis l'écart E1 du 15/12/2026.
 */
export type ClotureAEnregistrer = {
    interventionId: string;
    // Le montant enregistré que le serveur a lu, sur lequel il a calculé
    // l'écart (RG8) : la clôture ne s'applique que s'il vaut encore cela
    montantLu: number;
    // La date de clôture : le jour de Paris, à minuit (RG7)
    cloture: Date;
    // La trace, déjà mise en forme : « Clôture », et la justification d'un
    // écart dans la même entrée (RG8, RG12)
    entreeCommentaire: string;
};

/**
 * Ce que le contrôle d'une déclaration par le technicien lit (« (Technicien)
 * Déclarer une intervention réalisée 2.0 », RG1, RG2, RG3) : le
 * propriétaire, le statut, l'heure de début et le prix figé.
 */
export type EtatDeclaration = {
    technicienId: string;
    statut: StatutIntervention;
    datePrevue: Date; // heure de début
    prixFige: number;
};

/**
 * Une intervention planifiée telle que le repository la lit pour son
 * technicien (US-01 « Consulter la liste de mes interventions 2.0 »). Début
 * en Date : le use case calcule la section ; ce que le client a joint en
 * clair : le use case calcule le repère (RG7).
 */
export type InterventionTechnicien = {
    id: string;
    debut: Date;
    forfait: string;
    zone: ZoneInterventionTechnicienResponseDto | null; // premier créneau (écart W4)
    client: { prenom: string; nom: string };
    cycle: { type: string; marque: string };
    aCommentaire: boolean; // commentaire du client non vide
    nbPhotos: number; // photos jointes par le client
};

/**
 * Intervention en conflit telle que la lit le préremplissage de la création
 * par l'admin (RG3) : les ids bruts, que le use case revérifie un par un.
 */
export type InterventionAReprendre = {
    statut: StatutIntervention;
    clientId: string;
    adresseId: string;
    cycleId: string;
    forfaitId: string; // le forfait du prix figé
    commentaireClient: string | null;
    datePrevue: Date;
};

export interface IInterventionsRepository {
    // --- Création par l'admin pour un client ---
    /**
     * Clients actifs (rôle client) dont le nom, le prénom, l'e-mail ou le téléphone
     * contient `recherche`, casse ignorée ; au plus `limite` (RG2).
     */
    rechercherClients(
        recherche: string,
        limite: number,
    ): Promise<ClientCreationResponseDto[]>;
    /** Un client actif, ou null (inexistant, inactif ou autre rôle). */
    trouverClientCreation(
        clientId: string,
    ): Promise<ClientCreationResponseDto | null>;
    /** Le client, ses adresses (liens valides) et ses cycles, ou null (RG4). */
    trouverDonneesClient(
        clientId: string,
    ): Promise<DonneesClientCreationResponseDto | null>;
    trouverInterventionAReprendre(
        interventionId: string,
    ): Promise<InterventionAReprendre | null>;

    // --- Confirmation ---
    listerPlanifieesDuClient(
        clientId: string,
    ): Promise<InterventionPlanifiee[]>;
    cycleAppartientAuClient(
        cycleId: string,
        clientId: string,
    ): Promise<boolean>;
    /** Libellés de la marque et du type, ou null si l'un n'existe pas. */
    trouverMarqueEtType(
        marqueId: string,
        typeCycleId: string,
    ): Promise<{ marque: string; type: string } | null>;
    /** Position d'une adresse reliée au client (lien valide), ou null. */
    trouverAdresseDuClient(
        adresseId: string,
        clientId: string,
    ): Promise<{ latitude: number; longitude: number } | null>;
    trouverZonesActives(): Promise<ZoneAvecTrace[]>;
    trouverClient(
        clientId: string,
    ): Promise<{ email: string; prenom: string } | null>;
    /**
     * Une seule transaction (RG23) : cycle et adresse s'ils sont nouveaux,
     * intervention, puis créneaux par écriture conditionnelle. `ok: false` si
     * un créneau n'était plus dans l'état attendu : rien n'est enregistré.
     */
    reserverBloc(data: ReservationBloc): Promise<ResultatReservation>;
    /** Ajoute une entrée déjà formatée au commentaire partagé. */
    ajouterCommentaireSysteme(
        interventionId: string,
        entree: string,
    ): Promise<void>;

    // --- Réservation ---
    /** Nombre d'interventions au statut Planifiée du client (RG19). */
    compterPlanifieesDuClient(clientId: string): Promise<number>;
    trouverZone(zoneId: string): Promise<ZoneReservation | null>;
    /** Le forfait et son prix actif à l'instant `a`. */
    trouverForfait(
        forfaitId: string,
        a: Date,
    ): Promise<ForfaitReservation | null>;
    /**
     * Les créneaux de la zone dans [debut, fin[, tous statuts, triés par
     * heure de début puis par technicien : cet ordre fait le « premier
     * trouvé » de RG13.
     */
    trouverCreneauxDeLaZone(
        zoneId: string,
        debut: Date,
        fin: Date,
    ): Promise<CreneauPlanifie[]>;

    // --- Annulation par le client ---
    /** Ce que les règles d'annulation lisent, ou null si inexistante. */
    trouverInterventionAAnnuler(interventionId: string): Promise<{
        clientId: string;
        statut: StatutIntervention;
        datePrevue: Date;
    } | null>;
    /**
     * Une seule transaction (RG7) : statut passé Annulée seulement s'il vaut
     * encore `statutAttendu`, bloc libéré sous verrou, entrée ajoutée au
     * commentaire partagé. `ok: false` si le statut a changé : rien n'est fait.
     */
    annulerIntervention(d: {
        interventionId: string;
        statutAttendu: StatutIntervention;
        entreeCommentaire: string;
    }): Promise<{ ok: boolean }>;

    // --- Suivi par le client ---
    /** Interventions du client, sans ordre garanti : le use case trie. */
    getInterventionsByClientId(clientId: string): Promise<InterventionClient[]>;
    /** Détail d'une intervention, quel que soit son client, ou null. */
    trouverDetailIntervention(
        interventionId: string,
    ): Promise<DetailInterventionClient | null>;
    // --- Supervision par l'admin ---
    /** Une page d'un onglet, triée et filtrée par la base, et le total. */
    findInterventionsOnglet(recherche: RechercheOnglet): Promise<{
        interventions: AdminInterventionListItemResponseDto[];
        total: number;
    }>;
    /** Compteurs de Conflits, Planifiés et À clôturer (RG2). */
    compterParOnglet(): Promise<CompteursInterventionsResponseDto>;
    /**
     * Interventions d'une période (jours de Paris, bornes incluses), lues
     * avec la condition de l'onglet « toutes » filtré sur cette période :
     * le tableau de bord et la liste qu'il ouvre comptent les mêmes (RG10 de
     * « Consulter les alertes du tableau de bord 2.0 »).
     */
    trouverActivite(
        du: JourCalendaire,
        au: JourCalendaire,
    ): Promise<LigneActivite[]>;
    /** Fiche d'une intervention, quel que soit son client, ou null. */
    findFicheIntervention(id: string): Promise<FicheIntervention | null>;
    /**
     * Ajoute une entrée en tête du commentaire partagé et renvoie le
     * commentaire à jour, ou null si l'intervention n'existe pas.
     */
    ajouterCommentaire(id: string, entree: string): Promise<string | null>;
    // --- Modification du statut par l'admin ---
    /** Statut, clôture, créneaux et heure de début, ou null si inexistante. */
    trouverEtatTransition(id: string): Promise<EtatTransition | null>;
    /**
     * Une seule transaction (RG11) : statut changé seulement s'il vaut encore
     * `statutAttendu` et que l'intervention n'est pas clôturée, créneaux
     * revérifiés si exigé, trace ajoutée au commentaire partagé. `ok: false`
     * si l'état a changé entre-temps : rien n'est fait.
     */
    appliquerTransition(d: TransitionAAppliquer): Promise<{ ok: boolean }>;
    /** Prix figé et paiement existant, ou null si l'intervention n'existe pas. */
    trouverSaisiePaiement(id: string): Promise<SaisiePaiementLue | null>;
    // --- Contrôle du paiement et clôture (admin) ---
    /** Statut, clôture, prix figé et paiement, ou null si inexistante. */
    trouverEtatControle(id: string): Promise<EtatControle | null>;
    /**
     * Une seule transaction (RG13) : paiement remplacé et trace, seulement
     * si l'intervention est encore Réalisée, non clôturée, et son paiement
     * celui qui a été lu. `ok: false` : l'état a changé entre-temps.
     */
    enregistrerControle(d: ControleAEnregistrer): Promise<{ ok: boolean }>;
    /**
     * Une seule transaction (RG8, RG12, RG13) : date de clôture et trace,
     * seulement si l'intervention est encore Réalisée, non clôturée, et son
     * montant encaissé celui qui a été lu. `ok: false` : l'état a changé
     * entre-temps.
     */
    cloturer(d: ClotureAEnregistrer): Promise<{ ok: boolean }>;
    /**
     * Une seule transaction (RG11, RG13) : date de clôture vidée et trace,
     * seulement si l'intervention est encore Réalisée et clôturée. Aucune
     * lecture avant : `ok: false` couvre « inexistante », « non clôturée »
     * et « déjà rouverte entre-temps ».
     */
    retirerCloture(d: {
        interventionId: string;
        entreeCommentaire: string;
    }): Promise<{ ok: boolean }>;
    // --- Photos ---
    /** Propriétaire, statut et nombre de photos déjà jointes, ou null. */
    trouverEtatPhotos(interventionId: string): Promise<{
        clientId: string;
        statut: StatutIntervention;
        nbPhotos: number;
    } | null>;
    // --- Espace technicien ---
    // RG3, RG4 : les seules Planifiées du technicien, dans un ordre quelconque
    listerPlanifieesDuTechnicien(
        technicienId: string,
    ): Promise<InterventionTechnicien[]>;
    /** Propriétaire, statut, début et prix figé, ou null si inexistante. */
    trouverEtatDeclaration(id: string): Promise<EtatDeclaration | null>;
    createPhotos(
        interventionId: string,
        photos: { urlS3: string; cleS3: string }[],
        contexte: 'client' | 'technicien',
    ): Promise<void>;
}
