import { useCallback } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { adminPlanningService } from '../services/adminPlanningService';
import type { CalendrierTechnicien } from '../types/planning.types';

/**
 * Calendrier d'un technicien pour un mois : un point par jour planifié. Même
 * route que la page du technicien (« Consulter le planning d'un technicien
 * 2.0 »), réutilisée par l'écran de planification (CA21 de l'US-02
 * « Définir les blocs, la zone, les jours et la période 2.0 »).
 */
export function useCalendrierTechnicien(
    technicienId: string,
    // 'AAAA-MM' ; absent : le mois du jour, choisi par l'API (écran de
    // libération, qui lit aussi la date du jour dans la réponse)
    mois?: string,
) {
    // Loader stable : ne change, et ne recharge, qu'avec le technicien ou
    // le mois (flèches du calendrier)
    const loadCalendrier = useCallback(
        () => adminPlanningService.getCalendrierTechnicien(technicienId, mois),
        [technicienId, mois],
    );

    const { data, error } = useAsyncData<CalendrierTechnicien | null>(
        loadCalendrier,
        null,
        'Impossible de charger le calendrier du technicien.',
    );

    return { calendrier: data, error };
}
