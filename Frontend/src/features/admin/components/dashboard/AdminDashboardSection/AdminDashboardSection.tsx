import { CalendarCheck, MapPin, Wrench } from 'lucide-react';
import type { AdminStats } from '../../../types/dashboard.types';
import type {
    FiltresInterventions,
    OngletInterventions,
} from '../../../types/adminIntervention.types';
import { useAdminDashboard } from '../../../hooks/useAdminDashboard';
import { AlertesTableauDeBord } from '../AlertesTableauDeBord/AlertesTableauDeBord';
import { ActiviteDuMois } from '../ActiviteDuMois/ActiviteDuMois';
import { CarteTableauDeBord } from '../CarteTableauDeBord/CarteTableauDeBord';
import { ThemeTableauDeBord } from '../ThemeTableauDeBord/ThemeTableauDeBord';
import styles from './AdminDashboardSection.module.scss';

interface AdminDashboardSectionProps {
    // Clic sur une card qui ouvre la supervision des interventions : une
    // alerte (« Ouvrir la page de traitement d'une alerte 2.0 »), une card
    // de l'activité du mois, avec ses filtres, ou « Interventions
    // planifiées » (RG17)
    onOuvrirInterventions: (
        onglet: OngletInterventions,
        filtres?: FiltresInterventions,
    ) => void;
    onOuvrirPlanning: () => void; // alerte de couverture (RG5)
    onOuvrirZones: () => void; // « Zones actives » (RG17)
    onOuvrirTechniciens: () => void; // « Techniciens actifs » (RG17)
}

/**
 * Tableau de bord de l'admin, en trois thèmes : Activité du mois (avec son
 * chiffre d'affaires), Alertes, Ressources (RG2, revue par l'écart E13). La
 * section est remontée à chaque fois que l'admin y revient : les données
 * sont donc relues à chaque affichage (RG11).
 *
 * Deux lectures indépendantes : les alertes et les ressources
 * (GET /admin/stats), l'activité et le chiffre d'affaires du mois
 * (GET /admin/stats/activite, dans ActiviteDuMois). L'une peut échouer sans
 * masquer l'autre.
 */
export function AdminDashboardSection({
    onOuvrirInterventions,
    onOuvrirPlanning,
    onOuvrirZones,
    onOuvrirTechniciens,
}: AdminDashboardSectionProps) {
    const { stats, error } = useAdminDashboard();

    // Un tiret tant que la réponse manque, jamais un zéro trompeur
    const ressource = (cle: keyof AdminStats['chiffres']) =>
        stats ? stats.chiffres[cle] : '—';

    return (
        <div className={styles.wrapper}>
            <h1 className={styles.title}>Tableau de bord</h1>

            {error && <p className={styles.error}>{error}</p>}

            <ActiviteDuMois
                onOuvrirToutes={(filtres) =>
                    onOuvrirInterventions('toutes', filtres)
                }
            />

            <ThemeTableauDeBord titre="Alertes">
                {/* Pas d'alerte pendant le chargement : « Rien à traiter »
                    ne doit pas s'afficher avant d'avoir la réponse */}
                {stats && (
                    <AlertesTableauDeBord
                        alertes={stats.alertes}
                        onOuvrirConflits={() =>
                            onOuvrirInterventions('conflits')
                        }
                        onOuvrirCouverture={onOuvrirPlanning}
                        onOuvrirACloturer={() =>
                            onOuvrirInterventions('a-cloturer')
                        }
                    />
                )}
            </ThemeTableauDeBord>

            {/* Les trois chiffres de la V1, en dernier (RG9) */}
            <ThemeTableauDeBord titre="Ressources">
                <div className={styles.ressources}>
                    <CarteTableauDeBord
                        icone={<CalendarCheck />}
                        titre="Interventions planifiées"
                        chiffre={ressource('interventionsPlanifiees')}
                        onClick={() => onOuvrirInterventions('planifies')}
                    />
                    <CarteTableauDeBord
                        icone={<MapPin />}
                        titre="Zones actives"
                        chiffre={ressource('zonesActives')}
                        onClick={onOuvrirZones}
                    />
                    <CarteTableauDeBord
                        icone={<Wrench />}
                        titre="Techniciens actifs"
                        chiffre={ressource('techniciensActifs')}
                        onClick={onOuvrirTechniciens}
                    />
                </div>
            </ThemeTableauDeBord>
        </div>
    );
}
