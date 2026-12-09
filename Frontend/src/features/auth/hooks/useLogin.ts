import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../app/providers/authContext/useAuth';
import { authService } from '../services/authService';
import type { LoginPayload } from '../types/auth.types';
import type { Role } from '../../../app/providers/authContext/types/auth.types';

// Page d'arrivée selon le rôle : le technicien arrive directement sur « Mes
// interventions » (RG1 de « (Technicien) Consulter mes interventions 2.0 »)
const PAGE_D_ARRIVEE: Record<Role, string> = {
    admin: '/admin',
    technicien: '/technicien',
    client: '/',
};

export function useLogin() {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { login } = useAuth();
    const navigate = useNavigate();

    async function handleLogin(payload: LoginPayload) {
        setIsLoading(true);
        setError(null);

        try {
            const session = await authService.login(payload);
            login(session); // met à jour le contexte + localStorage
            navigate(PAGE_D_ARRIVEE[session.role]);
        } catch {
            setError('Email ou mot de passe incorrect.');
        } finally {
            setIsLoading(false); // toujours exécuté, succès ou échec
        }
    }

    return { handleLogin, isLoading, error };
}
