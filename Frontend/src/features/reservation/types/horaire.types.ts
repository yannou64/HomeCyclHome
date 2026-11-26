// Réponse de GET /horaires (US-02 « Calculer et proposer les horaires
// disponibles 2.0 »). Le backend ne renvoie que des heures de début réellement
// réservables : aucun technicien, aucun déplacement (RG15).

// Un horaire proposé : heure de début et heure de fin arrondie (RG16)
export type Horaire = {
    debut: string; // ISO 8601
    fin: string; // ISO 8601 — début + N créneaux de 30 min
};

// Période cherchée, du lendemain au 30ᵉ jour (RG4), calculée par le serveur :
// le calendrier s'en sert pour borner sa navigation sans calculer de jour.
export type PeriodeHoraires = {
    debut: string; // AAAA-MM-JJ
    fin: string; // AAAA-MM-JJ, compris
};

export type HorairesDisponibles = {
    periode: PeriodeHoraires;
    horaires: Horaire[]; // triés chronologiquement ; vide = aucun créneau
};
