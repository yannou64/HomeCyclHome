import type { CouleurZone } from '../../../shared/utils/couleursZones';

// Réponse de GET /technicien/interventions (US-01 « Consulter la liste de mes
// interventions 2.0 »). L'API classe et trie : l'écran affiche tel quel.

export type InterventionTechnicien = {
    id: string;
    debut: string; // instant ISO (UTC)
    forfait: string;
    // null si l'intervention n'a plus de créneau (cas anormal pour une Planifiée)
    zone: { nom: string; couleur: CouleurZone; isActive: boolean } | null;
    client: { prenom: string; nom: string };
    cycle: { type: string; marque: string };
    // Un seul repère : commentaire du client, photos, ou les deux (RG7).
    // Toujours faux dans Non traitées.
    repere: boolean;
};

export type MesInterventionsTechnicien = {
    nonTraitees: InterventionTechnicien[];
    aujourdhui: InterventionTechnicien[];
    aVenir: InterventionTechnicien[];
};

// Réponse de GET /technicien/interventions/:id (US-02 « Ouvrir la fiche de mon
// intervention 2.0 »)
export type FicheInterventionTechnicien = {
    id: string;
    forfait: string;
    zone: InterventionTechnicien['zone'];
    client: { prenom: string; nom: string; telephone: string; email: string };
    debut: string; // instant ISO
    fin: string; // fin arrondie au créneau, calculée par l'API
    adresse: {
        numero: string | null;
        rue: string;
        codePostal: string;
        ville: string;
        latitude: number;
        longitude: number;
    };
    cycle: { type: string; marque: string };
    prix: number; // prix figé
    commentaireClient: string | null; // null : emplacement masqué
    photosClient: { id: string; url: string }[]; // [] : emplacement masqué
    commentairePartage: string | null; // en entier, le plus récent en tête
};
