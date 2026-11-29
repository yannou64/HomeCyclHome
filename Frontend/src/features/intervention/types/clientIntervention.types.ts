// Statut vu par le client : « En conflit » n'arrive jamais jusqu'ici, l'API le
// remplace par « À reconfirmer » (RG4 de « (Client) Suivre et annuler ses
// interventions 2.0 »).
export type InterventionStatut =
    'Planifiee' | 'Realisee' | 'Annulee' | 'AReconfirmer';

// Réponse de GET /interventions — miroir de InterventionListItemResponseDto
export type InterventionClient = {
    id: string;
    statut: InterventionStatut;
    debut: string; // ISO 8601
    fin: string; // ISO 8601 — fin arrondie
    forfait: string;
    prix: number; // prix figé à la réservation
    cycle: string; // libellé donné par le client
    adresse: {
        numero: string | null;
        rue: string;
        codePostal: string;
        ville: string;
    };
    technicienPrenom: string;
};

// Réponse de GET /interventions/:id : ce que le client a lui-même joint
export type InterventionDetail = InterventionClient & {
    commentaire: string | null;
    photos: { id: string; url: string }[];
    // RG5 calculée par le serveur : vrai si le client peut l'annuler maintenant
    annulable: boolean;
};
