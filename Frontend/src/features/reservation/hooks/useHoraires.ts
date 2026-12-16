import { useCallback } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { reservationService } from '../services/reservationService';
import type { HorairesDisponibles } from '../../../shared/types/horaire.types';

// Donnée par défaut avant la première réponse : aucune période, aucun
// horaire, pas de grille
const AUCUN: HorairesDisponibles = {
    periode: { debut: '', fin: '' },
    horaires: [],
    grille: null,
};

/**
 * Horaires proposés pour la zone et le forfait du tunnel. Aucune période n'est
 * envoyée : le serveur la fixe (RG4) et la renvoie avec les horaires.
 */
export function useHoraires(zoneId: string, forfaitId: string) {
    // Loader stable : recréé (donc rechargé) seulement si la zone ou le
    // forfait change
    const loadHoraires = useCallback(
        () => reservationService.getHoraires(zoneId, forfaitId),
        [zoneId, forfaitId],
    );

    const { data, isLoading, error } = useAsyncData<HorairesDisponibles>(
        loadHoraires,
        AUCUN,
        'Impossible de charger les horaires disponibles.',
    );

    return {
        periode: data.periode,
        horaires: data.horaires,
        grille: data.grille,
        isLoading,
        error,
    };
}
