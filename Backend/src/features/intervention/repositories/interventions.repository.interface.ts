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

export interface IInterventionsRepository {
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
