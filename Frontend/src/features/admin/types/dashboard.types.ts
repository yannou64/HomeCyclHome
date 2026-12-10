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

/** Réponse de GET /admin/stats : alertes en tête, puis chiffres clés. */
export type AdminStats = {
    alertes: AlertesTableauDeBord;
    chiffres: {
        interventionsPlanifiees: number;
        zonesActives: number;
        techniciensActifs: number;
    };
};
