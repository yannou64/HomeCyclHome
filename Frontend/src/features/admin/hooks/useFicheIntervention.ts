import { useCallback, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { adminInterventionsService } from '../services/adminInterventionsService';
import { adminPlanningService } from '../services/adminPlanningService';
import type { AdminInterventionDetail } from '../types/adminIntervention.types';
import type { CalendrierTechnicien } from '../types/planning.types';
import { jourAParis } from '../utils/jourCalendrier';

/**
 * Fiche d'une intervention (US-02 « Consulter la fiche d'une intervention
 * 2.0 ») : la fiche, le calendrier du mois de son technicien (centré sur la
 * date de l'intervention, écart du 07/12/2026), et l'ajout d'un commentaire.
 */
export function useFicheIntervention(id: string) {
    const chargerFiche = useCallback(
        () => adminInterventionsService.getInterventionDetail(id),
        [id],
    );
    const fiche = useAsyncData<AdminInterventionDetail | null>(
        chargerFiche,
        null,
        'Impossible de charger la fiche de cette intervention.',
    );

    // Mois du calendrier : null tant que l'admin n'en a pas changé, c'est
    // alors celui de l'intervention (calculé au rendu, jamais stocké)
    const [moisChoisi, setMoisChoisi] = useState<string | null>(null);
    const technicienId = fiche.data?.planning.technicien.id;
    const jour = fiche.data ? jourAParis(fiche.data.dateDebut) : '';
    const mois = moisChoisi ?? jour.slice(0, 7);
    const chargerCalendrier = useCallback(
        () =>
            adminPlanningService.getCalendrierTechnicien(
                technicienId ?? '',
                mois,
            ),
        [technicienId, mois],
    );
    const calendrier = useAsyncData<CalendrierTechnicien | null>(
        chargerCalendrier,
        null,
        'Impossible de charger le calendrier du technicien.',
        { enabled: !!technicienId && mois !== '' }, // attend la fiche
    );

    // Ajout d'un commentaire : action déclenchée par l'admin, état local
    const [isEnvoi, setIsEnvoi] = useState(false);
    const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);
    const ajouterCommentaire = async (texte: string): Promise<boolean> => {
        setIsEnvoi(true);
        setErreurEnvoi(null);
        try {
            await adminInterventionsService.ajouterCommentaire(id, texte);
            fiche.reload(); // la fiche relue montre l'ajout en tête
            return true;
        } catch (err) {
            setErreurEnvoi(
                getApiErrorMessage(err, "Le commentaire n'a pas été ajouté."),
            );
            return false;
        } finally {
            setIsEnvoi(false);
        }
    };

    return {
        fiche: fiche.data,
        isLoading: fiche.isLoading,
        error: fiche.error,
        recharger: fiche.reload, // après un changement de statut
        calendrier: calendrier.data,
        jour, // jour de Paris de l'intervention : date mise en évidence
        mois,
        changerMois: (m: string) => m !== mois && setMoisChoisi(m),
        ajouterCommentaire,
        isEnvoi,
        erreurEnvoi,
    };
}
