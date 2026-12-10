import { CalendarCheck, MapPin, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AdminStats } from '../../../types/dashboard.types';
import type { OngletInterventions } from '../../../types/adminIntervention.types';
import { useAdminDashboard } from '../../../hooks/useAdminDashboard';
import { AlertesTableauDeBord } from '../AlertesTableauDeBord/AlertesTableauDeBord';
import styles from './AdminDashboardSection.module.scss';

// Les trois chiffres clés, sous les alertes (« Consulter les alertes du
// tableau de bord 2.0 », RG9) ; « Zones couvertes » devient « Zones actives »
const STAT_CARDS: {
    key: keyof AdminStats['chiffres'];
    label: string;
    Icon: LucideIcon;
    colorClass: string;
}[] = [
    {
        key: 'interventionsPlanifiees',
        label: 'Interventions planifiées',
        Icon: CalendarCheck,
        colorClass: 'colorBrown',
    },
    {
        key: 'zonesActives',
        label: 'Zones actives',
        Icon: MapPin,
        colorClass: 'colorViolet',
    },
    {
        key: 'techniciensActifs',
        label: 'Techniciens actifs',
        Icon: Wrench,
        colorClass: 'colorYellow',
    },
];

interface AdminDashboardSectionProps {
    // Clic sur une alerte : la page où elle se traite (« Ouvrir la page de
    // traitement d'une alerte 2.0 »)
    onOuvrirInterventions: (onglet: OngletInterventions) => void;
    onOuvrirPlanning: () => void;
}

/**
 * Tableau de bord de l'admin : les alertes en tête (RG2), puis les chiffres
 * clés. La section est remontée à chaque fois que l'admin y revient : les
 * données sont donc relues à chaque affichage (RG11).
 */
export function AdminDashboardSection({
    onOuvrirInterventions,
    onOuvrirPlanning,
}: AdminDashboardSectionProps) {
    const { stats, isLoading, error } = useAdminDashboard();

    return (
        <div className={styles.wrapper}>
            <h1 className={styles.title}>Tableau de bord</h1>

            {error && <p className={styles.error}>{error}</p>}

            {/* Pas d'alerte pendant le chargement : « Rien à traiter »
                ne doit pas s'afficher avant d'avoir la réponse */}
            {stats && (
                <AlertesTableauDeBord
                    alertes={stats.alertes}
                    onOuvrirConflits={() => onOuvrirInterventions('conflits')}
                    onOuvrirCouverture={onOuvrirPlanning}
                    onOuvrirACloturer={() =>
                        onOuvrirInterventions('a-cloturer')
                    }
                />
            )}

            <div className={styles.grid}>
                {STAT_CARDS.map(({ key, label, Icon, colorClass }) => (
                    <div key={key} className={styles.card}>
                        <Icon
                            className={`${styles.icon} ${styles[colorClass]}`}
                            strokeWidth={1.5}
                        />
                        <span
                            className={`${styles.value} ${styles[colorClass]}`}
                        >
                            {isLoading ? '—' : (stats?.chiffres[key] ?? 0)}
                        </span>
                        <span className={styles.label}>{label}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
