import type { CouleurZone } from '../../zones/dto/couleur-zone';

// Jeton d'injection : l'interface disparaît à la compilation, Nest
// retrouve l'implémentation par ce nom (voir le module).
export const ADMIN_STATS_REPO = 'ADMIN_STATS_REPO';

/** Une zone active, telle que l'alerte de couverture l'affiche. */
export type ZoneActive = { id: string; nom: string; couleur: CouleurZone };

/**
 * Lectures propres au tableau de bord. Les compteurs d'interventions et la
 * dernière couverture n'y sont pas : ils viennent des pages sources (RG10).
 */
export interface IAdminStatsRepository {
    /** Les zones actives (RG6 : une zone inactive n'est jamais signalée). */
    trouverZonesActives(): Promise<ZoneActive[]>;
    /** Le nombre de techniciens au compte actif (chiffre clé, RG9). */
    compterTechniciensActifs(): Promise<number>;
}
