import { useState } from 'react';
import { AdminSidebar, type AdminSection } from '../AdminSidebar/AdminSidebar';
import { AdminDashboardSection } from '../../dashboard/AdminDashboardSection/AdminDashboardSection';
import { AdminUsersSection } from '../../users/AdminUsersSection/AdminUsersSection';
import { AdminCyclesSection } from '../../cycles/AdminCyclesSection/AdminCyclesSection';
import { AdminForfaitsSection } from '../../forfaits/AdminForfaitsSection/AdminForfaitsSection';
import { AdminZonesSection } from '../../zones/AdminZonesSection/AdminZonesSection';
import { AdminAffectationsSection } from '../../affectations/AdminAffectationsSection/AdminAffectationsSection';
import { AdminPlanningSection } from '../../planning/AdminPlanningSection/AdminPlanningSection';
import { AdminInterventionsSection } from '../../interventions/AdminInterventionsSection/AdminInterventionsSection';
import type {
    FiltresInterventions,
    OngletInterventions,
} from '../../../types/adminIntervention.types';
import type { FiltresUtilisateurs } from '../../../types/admin.types';
import styles from './AdminLayout.module.scss';

// Tailwind chargé uniquement dans le contexte admin
import '../../../../../app/styles/tailwind.css';

export function AdminLayout() {
    const [activeSection, setActiveSection] =
        useState<AdminSection>('dashboard');
    // Onglet d'arrivée de la section Interventions : Conflits, sauf quand on
    // vient d'une alerte du tableau de bord (« Ouvrir la page de traitement
    // d'une alerte 2.0 », RG3, RG7)
    const [ongletInterventions, setOngletInterventions] =
        useState<OngletInterventions>('conflits');
    // Filtres de « Toutes » à l'arrivée : aucun, sauf depuis une card de
    // l'activité du mois (« Consulter les alertes du tableau de bord 2.0 »,
    // RG17 : la période du mois, et le statut pour Planifiées et Annulées)
    const [filtresInterventions, setFiltresInterventions] =
        useState<FiltresInterventions>({});
    // Filtres de la page Utilisateurs à l'arrivée : aucun, sauf depuis la
    // card « Techniciens actifs » (RG17)
    const [filtresUtilisateurs, setFiltresUtilisateurs] =
        useState<FiltresUtilisateurs>({});

    // Menu latéral : la section s'ouvre dans son état par défaut
    const changerSection = (section: AdminSection) => {
        setOngletInterventions('conflits');
        setFiltresInterventions({});
        setFiltresUtilisateurs({});
        setActiveSection(section);
    };

    // Clic sur une card du tableau de bord qui ouvre la supervision : une
    // alerte (Conflits, À clôturer), une card de l'activité du mois (Toutes,
    // filtrée) ou « Interventions planifiées » (Planifiés)
    const ouvrirInterventions = (
        onglet: OngletInterventions,
        filtres: FiltresInterventions = {},
    ) => {
        setOngletInterventions(onglet);
        setFiltresInterventions(filtres);
        setActiveSection('interventions');
    };

    // Card « Techniciens actifs » (RG17) : la page Utilisateurs filtrée sur
    // les techniciens au compte actif, la condition même du chiffre (RG10)
    const ouvrirTechniciens = () => {
        setFiltresUtilisateurs({ role: 'technicien', isActif: true });
        setActiveSection('utilisateurs');
    };

    return (
        <div className={styles.layout}>
            <AdminSidebar
                activeSection={activeSection}
                onSectionChange={changerSection}
            />
            <main className={styles.content}>
                {activeSection === 'dashboard' ? (
                    <AdminDashboardSection
                        onOuvrirInterventions={ouvrirInterventions}
                        // RG5 : la page Planning s'ouvre sur son affichage
                        // par défaut, aujourd'hui
                        onOuvrirPlanning={() => setActiveSection('planning')}
                        onOuvrirZones={() => setActiveSection('zones')}
                        onOuvrirTechniciens={ouvrirTechniciens}
                    />
                ) : activeSection === 'utilisateurs' ? (
                    <AdminUsersSection filtresInitiaux={filtresUtilisateurs} />
                ) : activeSection === 'cycles' ? (
                    <AdminCyclesSection />
                ) : activeSection === 'zones' ? (
                    <AdminZonesSection />
                ) : activeSection === 'affectations' ? (
                    <AdminAffectationsSection />
                ) : activeSection === 'planning' ? (
                    <AdminPlanningSection />
                ) : activeSection === 'forfaits' ? (
                    <AdminForfaitsSection />
                ) : activeSection === 'interventions' ? (
                    <AdminInterventionsSection
                        ongletInitial={ongletInterventions}
                        filtresInitiaux={filtresInterventions}
                    />
                ) : (
                    <p className={styles.placeholder}>
                        Section « {activeSection} » — à venir
                    </p>
                )}
            </main>
        </div>
    );
}
