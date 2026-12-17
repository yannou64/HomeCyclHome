import type { CouleurZone } from '../../../shared/utils/couleursZones';

/** Une zone de l'alerte « Couverture qui s'épuise ». */
export type ZoneAlerte = {
    id: string;
    nom: string;
    couleur: CouleurZone;
    // Dernier jour couvert ('AAAA-MM-JJ'), null = « plus aucun créneau »
    couverteJusquau: string | null;
};

/** Les trois alertes, à zéro ou non : la page masque celles à zéro. */
export type AlertesTableauDeBord = {
    conflits: number;
    couverture: ZoneAlerte[]; // déjà triées par l'API
    aCloturer: number;
};

/** Un jour de l'histogramme du mois : ses interventions par statut. */
export type JourActivite = {
    jour: string; // 'AAAA-MM-JJ', jour de Paris
    planifiees: number;
    enConflit: number;
    realisees: number; // les Annulées n'y figurent pas
};

/**
 * Réponse de GET /admin/stats/activite (US-03 « Afficher l'activité et le
 * chiffre d'affaires du mois 2.0 »). Tout est calculé par l'API.
 */
export type ActiviteMois = {
    // Le mois en cours, en jours de Paris : sert aussi de filtre de période
    // à la liste que les cards ouvrent (RG17)
    mois: { du: string; au: string };
    // Aujourd'hui ('AAAA-MM-JJ', jour de Paris), calculé par le serveur : le
    // repère « Aujourd'hui » de l'histogramme (RG16)
    aujourdhui: string;
    activite: {
        total: number;
        planifiees: number;
        cloturees: number;
        annulees: number;
    };
    chiffreAffaires: { reel: number; previsionnel: number }; // en euros
    histogramme: JourActivite[]; // du 1er au dernier jour du mois
};

/** Réponse de GET /admin/stats : alertes en tête, puis chiffres clés. */
export type AdminStats = {
    alertes: AlertesTableauDeBord;
    chiffres: {
        interventionsPlanifiees: number;
        zonesActives: number;
        techniciensActifs: number;
    };
};
