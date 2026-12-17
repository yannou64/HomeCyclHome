import type { Role } from '../../../app/providers/authContext/types/auth.types';
import type { PaginationMeta } from '../../../shared/types/pagination.types';

export type { PaginationMeta };

export type AdminUser = {
    id: string;
    nom: string;
    prenom: string;
    email: string;
    telephone: string;
    role: Role;
    isActif: boolean;
    dateCreation: string;
};

export type PaginatedUsers = {
    data: AdminUser[];
    meta: PaginationMeta;
};

export type GetUsersParams = {
    page?: number;
    limit?: number;
    search?: string;
    role?: Role;
    isActif?: boolean;
};

// Filtres de la page Utilisateurs réglables à l'arrivée, sans la pagination
export type FiltresUtilisateurs = Pick<
    GetUsersParams,
    'search' | 'role' | 'isActif'
>;

export type CreateUserPayload = {
    nom: string;
    prenom: string;
    email: string;
    telephone: string;
    role: Role;
    password: string;
};

export type UpdateUserPayload = Partial<Omit<CreateUserPayload, 'password'>>;
