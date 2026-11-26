import { useState } from 'react';
import { interventionService } from '../services/interventionService';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';
import type {
    CreateInterventionRequest,
    InterventionCreated,
} from '../types/intervention.types';

export function useCreateIntervention() {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Code métier du refus (HORAIRE_INDISPONIBLE, LIMITE_ATTEINTE…) : l'écran
    // propose le retour au calendrier ou le lien vers ses interventions
    const [errorCode, setErrorCode] = useState<string | null>(null);

    const createIntervention = async (
        request: CreateInterventionRequest,
        photos?: File[],
    ): Promise<{
        intervention: InterventionCreated;
        photoUrls: string[];
    }> => {
        setIsLoading(true);
        setError(null);
        setErrorCode(null);
        try {
            const intervention = await interventionService.create(request);

            // Photos envoyées après la réservation, par leur propre route :
            // un échec ne remet pas la réservation en cause (écart du
            // 26/11/2026). Les limites sont contrôlées à la saisie et par la
            // route photos.
            let photoUrls: string[] = [];
            if (photos && photos.length > 0) {
                try {
                    const uploaded = await interventionService.uploadPhotos(
                        intervention.id,
                        photos,
                    );
                    photoUrls = uploaded.urls;
                } catch {
                    // silencieux — l'intervention est créée, les photos sont perdues
                }
            }

            return { intervention, photoUrls };
        } catch (err: unknown) {
            setError(getApiErrorMessage(err, 'Une erreur est survenue.'));
            setErrorCode(getApiErrorCode(err));
            throw err;
        } finally {
            setIsLoading(false);
        }
    };

    return { createIntervention, isLoading, error, errorCode };
}
