// Réponse de GET /horaires (US-02 « Calculer et proposer les horaires
// disponibles 2.0 ») et de GET /admin/interventions/creation/horaires (US-02
// « Choisir un horaire pour le client 2.0 »). Le backend ne renvoie que des
// heures de début réellement réservables : aucun technicien, aucun
// déplacement.

// Un horaire proposé : heure de début et heure de fin arrondie (RG16)
export type Horaire = {
    debut: string; // ISO 8601
    fin: string; // ISO 8601 — début + N créneaux de 30 min
};

// Période cherchée, calculée par le serveur (du lendemain au 30ᵉ jour pour
// le client, d'aujourd'hui au 30ᵉ jour pour l'admin) :
// le calendrier s'en sert pour borner sa navigation sans calculer de jour.
export type PeriodeHoraires = {
    debut: string; // AAAA-MM-JJ
    fin: string; // AAAA-MM-JJ, compris
};

// Bornes de la grille du calendrier (RG15), calculées par le serveur sur tous
// les jours de la période : la même grille pour chaque jour
export type GrilleHoraires = {
    debut: string; // « HH:MM », premier début arrondi à l'heure inférieure
    fin: string; // « HH:MM », dernière fin arrondie à l'heure supérieure
};

export type HorairesDisponibles = {
    periode: PeriodeHoraires;
    horaires: Horaire[]; // triés chronologiquement ; vide = aucun créneau
    grille: GrilleHoraires | null; // null exactement quand horaires est vide
};
