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
