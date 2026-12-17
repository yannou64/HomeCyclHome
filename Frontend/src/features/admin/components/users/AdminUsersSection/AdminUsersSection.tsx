import { useState } from 'react';
import { UsersTable } from '../UsersTable/UsersTable';
import { UserFormDialog } from '../UserFormDialog/UserFormDialog';
import { DeleteConfirmDialog } from '../DeleteConfirmDialog/DeleteConfirmDialog';
import { useAdminUsers } from '../../../hooks/useAdminUsers';
import type {
    AdminUser,
    CreateUserPayload,
    FiltresUtilisateurs,
    UpdateUserPayload,
} from '../../../types/admin.types';

interface AdminUsersSectionProps {
    // Filtres à l'arrivée : aucun depuis le menu, les techniciens actifs
    // depuis la card du tableau de bord (« Consulter les alertes du tableau
    // de bord 2.0 », RG17)
    filtresInitiaux?: FiltresUtilisateurs;
}

/**
 * Page Utilisateurs de l'admin : la table filtrée et paginée, et ses deux
 * dialogues (création ou modification, suppression). Sortie d'AdminLayout,
 * sur le modèle de la section Interventions : remontée à chaque visite, elle
 * repart de ses filtres initiaux.
 */
export function AdminUsersSection({ filtresInitiaux }: AdminUsersSectionProps) {
    const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
    const [deletingUser, setDeletingUser] = useState<AdminUser | null>(null);
    const [isFormOpen, setIsFormOpen] = useState(false);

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
    } = useAdminUsers(filtresInitiaux);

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
        <>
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
        </>
    );
}
