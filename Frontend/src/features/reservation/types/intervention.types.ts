import type {
    AdresseBooking,
    CycleBooking,
} from '../../../app/providers/reservationContext/types/reservation.types';

// Entrée du service — utilise les types frontend du context
export type CreateInterventionRequest = {
    adresse: AdresseBooking;
    cycle: CycleBooking;
    forfaitId: string;
    debut: string; // ISO 8601 — horaire choisi ; le serveur recalcule le bloc (RG22)
    commentaire?: string;
};

// Réponse de GET /interventions/limite (US-01) : comptage à l'entrée du tunnel
export type LimiteInterventions = {
    planifiees: number;
    limiteAtteinte: boolean; // vrai : la confirmation refusera la réservation
};

// Réponse de POST /interventions (US-04) — miroir de InterventionReserveeResponseDto
export type InterventionCreated = {
    id: string;
    statut: 'Planifiee';
    debut: string; // ISO 8601
    fin: string; // ISO 8601 — fin arrondie
};
