// « (Admin) Créer une intervention pour un client 2.0 » : types des réponses
// de l'API et du corps des requêtes.

// Un client retrouvé par l'admin (RG2)
export type ClientCreation = {
    id: string;
    prenom: string;
    nom: string;
    email: string;
    telephone: string;
};

export type AdresseClientCreation = {
    id: string;
    titre: string | null; // libellé choisi par le client (« Maison »…)
    numero: string | null;
    rue: string;
    codePostal: string;
    ville: string;
};

export type CycleClientCreation = {
    id: string;
    libelle: string;
    marque: string;
    type: string;
};

// Le client choisi, ses adresses et ses cycles : les seules valeurs
// proposées (RG4)
export type DonneesClientCreation = {
    client: ClientCreation;
    adresses: AdresseClientCreation[];
    cycles: CycleClientCreation[];
};

// Valeurs reprises d'une intervention en conflit (RG3) : null = devenue
// invalide, le champ reste vide
export type PreremplissageCreation = {
    interventionId: string;
    client: ClientCreation;
    adresseId: string | null;
    cycleId: string | null;
    forfaitId: string | null;
    commentaireClient: string | null;
    dateOrigine: string; // ISO 8601
};

// Un forfait proposable : actif et tarifé (liste du tunnel de réservation)
export type ForfaitCreation = {
    id: string;
    nom: string;
    dureeMinutes: number;
    prixActif: number | null;
};

// La demande, sans l'horaire : vérifiée avant de passer à l'horaire
export type DemandeCreationPayload = {
    clientId: string;
    adresseId: string;
    cycleId: string;
    forfaitId: string;
};

// La demande vérifiée par le serveur, avec le commentaire saisi : ce que
// l'horaire, puis la confirmation, reprennent
// Les libellés servent au récapitulatif de la confirmation.
export type DemandeVerifiee = DemandeCreationPayload & {
    commentaire: string;
    libelles: {
        client: string;
        adresse: string;
        cycle: string;
        forfait: string;
    };
};

// Corps de la confirmation (US-03) : la demande, l'horaire et, depuis un
// conflit, l'intervention d'origine. Jamais le technicien : il est recalculé.
export type CreerInterventionPourClientPayload = DemandeCreationPayload & {
    debut: string; // ISO 8601
    commentaire?: string;
    interventionEnConflitId?: string;
};

// Intervention créée
export type InterventionCreee = {
    id: string;
    statut: 'Planifiee';
    debut: string;
    fin: string;
};
