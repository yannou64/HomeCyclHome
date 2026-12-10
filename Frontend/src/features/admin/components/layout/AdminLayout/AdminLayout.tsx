import { useState } from 'react';
import { AdminSidebar, type AdminSection } from '../AdminSidebar/AdminSidebar';
import { AdminDashboardSection } from '../../dashboard/AdminDashboardSection/AdminDashboardSection';
import { UsersTable } from '../../users/UsersTable/UsersTable';
import { UserFormDialog } from '../../users/UserFormDialog/UserFormDialog';
import { DeleteConfirmDialog } from '../../users/DeleteConfirmDialog/DeleteConfirmDialog';
import { AdminCyclesSection } from '../../cycles/AdminCyclesSection/AdminCyclesSection';
import { AdminForfaitsSection } from '../../forfaits/AdminForfaitsSection/AdminForfaitsSection';
import { AdminZonesSection } from '../../zones/AdminZonesSection/AdminZonesSection';
import { AdminAffectationsSection } from '../../affectations/AdminAffectationsSection/AdminAffectationsSection';
import { AdminPlanningSection } from '../../planning/AdminPlanningSection/AdminPlanningSection';
import { AdminInterventionsSection } from '../../interventions/AdminInterventionsSection/AdminInterventionsSection';
import { useAdminUsers } from '../../../hooks/useAdminUsers';
import type { OngletInterventions } from '../../../types/adminIntervention.types';
import type {
    AdminUser,
    CreateUserPayload,
    UpdateUserPayload,
} from '../../../types/admin.types';
import styles from './AdminLayout.module.scss';

// Tailwind chargé uniquement dans le contexte admin
import '../../../../../app/styles/tailwind.css';

export function AdminLayout() {
    const [activeSection, setActiveSection] =
        useState<AdminSection>('dashboard');
    const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
    const [deletingUser, setDeletingUser] = useState<AdminUser | null>(null);
    const [isFormOpen, setIsFormOpen] = useState(false);
    // Onglet d'arrivée de la section Interventions : Conflits, sauf quand on
    // vient d'une alerte du tableau de bord (« Ouvrir la page de traitement
    // d'une alerte 2.0 », RG3, RG7)
    const [ongletInterventions, setOngletInterventions] =
        useState<OngletInterventions>('conflits');

    // Menu latéral : la section s'ouvre dans son état par défaut
    const changerSection = (section: AdminSection) => {
        setOngletInterventions('conflits');
        setActiveSection(section);
    };

    // Clic sur l'alerte des conflits ou des interventions à clôturer
    const ouvrirInterventions = (onglet: OngletInterventions) => {
        setOngletInterventions(onglet);
        setActiveSection('interventions');
    };

    // Source de vérité unique — partagée entre la table et les dialogs
    const {
        users,
        meta,
        isLoading,
        error,
        filters,
        setPage,
        setSearch,
        setRoleFilter,
        setStatutFilter,
        createUser,
        updateUser,
        deleteUser,
    } = useAdminUsers();

    const handleEdit = (user: AdminUser) => {
        setEditingUser(user);
        setIsFormOpen(true);
    };

    const handleAdd = () => {
        setEditingUser(null);
        setIsFormOpen(true);
    };

    const handleFormClose = () => {
        setIsFormOpen(false);
        setEditingUser(null);
    };

    const handleFormSubmit = async (
        data: CreateUserPayload | UpdateUserPayload,
    ) => {
        if (editingUser) {
            await updateUser(editingUser.id, data as UpdateUserPayload);
        } else {
            await createUser(data as CreateUserPayload);
        }
    };

    const handleDeleteConfirm = async () => {
        if (deletingUser) await deleteUser(deletingUser.id);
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
                    />
                ) : activeSection === 'utilisateurs' ? (
                    <UsersTable
                        users={users}
                        meta={meta}
                        isLoading={isLoading}
                        error={error}
                        filters={filters}
                        onSearch={setSearch}
                        onRoleFilter={setRoleFilter}
                        onStatutFilter={setStatutFilter}
                        onPageChange={setPage}
                        onAdd={handleAdd}
                        onEdit={handleEdit}
                        onDelete={setDeletingUser}
                    />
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
                    />
                ) : (
                    <p className={styles.placeholder}>
                        Section « {activeSection} » — à venir
                    </p>
                )}
            </main>

            <UserFormDialog
                isOpen={isFormOpen}
                onClose={handleFormClose}
                onSubmit={handleFormSubmit}
                user={editingUser ?? undefined}
            />

            <DeleteConfirmDialog
                isOpen={!!deletingUser}
                onClose={() => setDeletingUser(null)}
                onConfirm={handleDeleteConfirm}
                user={deletingUser}
            />
        </div>
    );
}
