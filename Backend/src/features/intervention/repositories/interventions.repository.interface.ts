import type { InterventionListItemResponseDto } from '../dto/output/intervention-list-item-response.dto';
import type { AdminInterventionListItemResponseDto } from '../dto/output/admin-intervention-list-item-response.dto';
import type { AdminInterventionDetailResponseDto } from '../dto/output/admin-intervention-detail-response.dto';
import type { CreneauPlanifie } from '../../../shared/domain/blocs';

// Jeton d'injection : l'interface disparaît à la compilation, Nest
// retrouve l'implémentation par ce nom (voir le module).
export const INTERVENTIONS_REPO = 'INTERVENTIONS_REPO';

export type GetAdminInterventionsParams = {
    statut?: 'Planifiee' | 'enRetard' | 'archivees';
    zoneId?: string;
    technicienId?: string;
    page: number;
    limit: number;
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
};

export type ResultatReservation =
    { ok: true; interventionId: string } | { ok: false }; // un créneau n'était plus dans l'état attendu

export interface IInterventionsRepository {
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

    getInterventionsByClientId(
        clientId: string,
    ): Promise<InterventionListItemResponseDto[]>;
    findAllInterventions(params: GetAdminInterventionsParams): Promise<{
        interventions: AdminInterventionListItemResponseDto[];
        total: number;
    }>;
    findInterventionDetailById(
        id: string,
    ): Promise<AdminInterventionDetailResponseDto | null>;
    // --- Photos ---
    isInterventionOwnedByClient(
        interventionId: string,
        clientId: string,
    ): Promise<boolean>;
    getPhotosCount(interventionId: string): Promise<number>;
    createPhotos(
        interventionId: string,
        photos: { urlS3: string; cleS3: string }[],
        contexte: 'client' | 'technicien',
    ): Promise<void>;
}
