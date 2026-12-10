import { Injectable, Inject } from '@nestjs/common';
import type {
    AdminStatsResponseDto,
    AdminStatsZoneAlerteResponseDto,
} from '../dto/output/admin-stats-response.dto';
import {
    ADMIN_STATS_REPO,
    type IAdminStatsRepository,
    type ZoneActive,
} from '../repositories/admin-stats.repository.interface';
import {
    PLANNING_REPO,
    type IPlanningRepository,
} from '../../planning/repositories/planning.repository.interface';
import { GetCompteursInterventionsUseCase } from '../../intervention/use-cases/get-compteurs-interventions.use-case';
import {
    ajouterJours,
    aujourdHui,
    jourTravail,
    type JourCalendaire,
} from '../../../shared/domain/jour-travail';

/** Horizon de l'alerte de couverture, en jours (RG4). */
const HORIZON_COUVERTURE_JOURS = 15;

/**
 * Zones de l'alerte « Couverture qui s'épuise » (RG4, RG5), déjà triées.
 *
 * Tout se compare en jours de Paris (JourCalendaire, « YYYY-MM-DD ») : deux
 * chaînes de ce format se comparent dans l'ordre chronologique.
 * - pas de créneau, ou dernier jour avant aujourd'hui → « plus aucun
 *   créneau » (couverteJusquau null) ; un dernier créneau aujourd'hui, même
 *   déjà passé dans la journée, couvre encore aujourd'hui (écart E2 du
 *   10/12/2026) ;
 * - dernier jour avant aujourd'hui + 15 → signalée avec ce jour ;
 * - sinon → non signalée.
 *
 * @param zones les zones actives (le filtre RG6 est fait par la base)
 * @param derniers début (UTC) du dernier créneau de chaque zone, tous
 *   statuts et techniciens confondus, comme sur la page Planning
 * @param aujourdhui le jour de Paris où l'on consulte
 */
export function zonesACouvrir(
    zones: ZoneActive[],
    derniers: Map<string, Date>,
    aujourdhui: JourCalendaire,
): AdminStatsZoneAlerteResponseDto[] {
    const limite = ajouterJours(aujourdhui, HORIZON_COUVERTURE_JOURS);
    const signalees: AdminStatsZoneAlerteResponseDto[] = [];

    for (const zone of zones) {
        const dernier = derniers.get(zone.id);
        // Jour dans le fuseau d'exploitation, jamais en UTC (CA12)
        const dernierJour = dernier ? jourTravail(dernier) : null;

        if (dernierJour === null || dernierJour < aujourdhui) {
            signalees.push({ ...zone, couverteJusquau: null });
        } else if (dernierJour < limite) {
            signalees.push({ ...zone, couverteJusquau: dernierJour });
        }
    }

    // « plus aucun créneau » d'abord, puis de la date la plus proche à la
    // plus lointaine ; à égalité, par nom, pour un ordre stable
    return signalees.sort((a, b) => {
        if (a.couverteJusquau !== b.couverteJusquau) {
            if (a.couverteJusquau === null) return -1;
            if (b.couverteJusquau === null) return 1;
            return a.couverteJusquau < b.couverteJusquau ? -1 : 1;
        }
        return a.nom.localeCompare(b.nom, 'fr');
    });
}

/**
 * Tableau de bord de l'admin (« Consulter les alertes du tableau de bord
 * 2.0 », séquence de l'US-01) : les trois alertes et les trois chiffres clés,
 * recalculés à chaque appel (RG11).
 *
 * Il ne produit aucun signal (RG10) : les compteurs viennent du use case des
 * onglets Interventions (même condition que leurs listes), la dernière
 * couverture du repository du planning (même calcul que la page Planning).
 * Seule la règle des 15 jours et le tri sont propres au tableau de bord.
 */
@Injectable()
export class GetAdminStatsUseCase {
    constructor(
        @Inject(ADMIN_STATS_REPO) private readonly repo: IAdminStatsRepository,
        // Une dépendance réduite par Pick exige son jeton explicite
        @Inject(GetCompteursInterventionsUseCase)
        private readonly compteurs: Pick<
            GetCompteursInterventionsUseCase,
            'execute'
        >,
        @Inject(PLANNING_REPO)
        private readonly planning: Pick<
            IPlanningRepository,
            'derniersCreneaux'
        >,
    ) {}

    async execute(): Promise<AdminStatsResponseDto> {
        // Lectures indépendantes : en parallèle
        const [compteurs, zones, derniers, techniciensActifs] =
            await Promise.all([
                this.compteurs.execute(),
                this.repo.trouverZonesActives(),
                this.planning.derniersCreneaux(),
                this.repo.compterTechniciensActifs(),
            ]);

        return {
            alertes: {
                conflits: compteurs.conflits,
                couverture: zonesACouvrir(
                    zones,
                    derniers.parZone,
                    aujourdHui(),
                ),
                aCloturer: compteurs.aCloturer,
            },
            chiffres: {
                // Même condition que l'onglet Planifiés
                interventionsPlanifiees: compteurs.planifies,
                zonesActives: zones.length,
                techniciensActifs,
            },
        };
    }
}
