import { useCallback } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import type { HorairesDisponibles } from '../../../shared/types/horaire.types';
import { adminInterventionsService } from '../services/adminInterventionsService';
import type { DemandeCreationPayload } from '../types/creationIntervention.types';

// Avant la première réponse : aucune période, aucun horaire, pas de grille
const AUCUN: HorairesDisponibles = {
    periode: { debut: '', fin: '' },
    horaires: [],
    grille: null,
};

/**
 * Horaires proposés à l'admin pour la demande vérifiée (US-02 « Choisir un
 * horaire pour le client 2.0 »). La période (d'aujourd'hui au 30ᵉ jour) est
 * fixée et renvoyée par le serveur (RG6).
 */
export function useHorairesCreation({
    clientId,
    adresseId,
    cycleId,
    forfaitId,
}: DemandeCreationPayload) {
    const charger = useCallback(
        () =>
            adminInterventionsService.getHorairesCreation({
                clientId,
                adresseId,
                cycleId,
                forfaitId,
            }),
        [clientId, adresseId, cycleId, forfaitId],
    );
    const { data, isLoading, error } = useAsyncData<HorairesDisponibles>(
        charger,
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
