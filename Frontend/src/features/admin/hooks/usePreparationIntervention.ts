import { useCallback, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { adminInterventionsService } from '../services/adminInterventionsService';
import type {
    DemandeCreationPayload,
    DonneesClientCreation,
    ForfaitCreation,
} from '../types/creationIntervention.types';

const chargerForfaits = () =>
    adminInterventionsService.getForfaitsProposables();

/**
 * Données du formulaire de préparation (US-01 « Préparer une intervention
 * pour un client 2.0 ») : les listes du client choisi, les forfaits
 * proposables, et la vérification de la demande avant l'horaire.
 */
export function usePreparationIntervention(clientId: string | null) {
    const chargerDonnees = useCallback(
        () => adminInterventionsService.getDonneesClient(clientId ?? ''),
        [clientId],
    );
    const donnees = useAsyncData<DonneesClientCreation | null>(
        chargerDonnees,
        null,
        'Impossible de charger les adresses et les cycles du client.',
        { enabled: clientId !== null },
    );
    const forfaits = useAsyncData<ForfaitCreation[]>(
        chargerForfaits,
        [],
        'Impossible de charger les forfaits.',
    );

    // Vérification : action de l'admin, état local
    const [isVerification, setIsVerification] = useState(false);
    const [erreurVerification, setErreurVerification] = useState<string | null>(
        null,
    );
    const verifier = async (
        demande: DemandeCreationPayload,
    ): Promise<boolean> => {
        setIsVerification(true);
        setErreurVerification(null);
        try {
            await adminInterventionsService.verifierDemande(demande);
            return true;
        } catch (err) {
            // Adresse hors zone (CA14), forfait devenu indisponible…
            setErreurVerification(
                getApiErrorMessage(err, 'La demande n’a pas pu être vérifiée.'),
            );
            return false;
        } finally {
            setIsVerification(false);
        }
    };

    return {
        // Les listes d'un autre client ne s'affichent pas pendant le
        // chargement du nouveau
        donnees:
            donnees.data && donnees.data.client.id === clientId
                ? donnees.data
                : null,
        isChargementDonnees: donnees.isLoading,
        erreurDonnees: donnees.error,
        forfaits: forfaits.data,
        erreurForfaits: forfaits.error,
        verifier,
        isVerification,
        erreurVerification,
        effacerErreurVerification: () => setErreurVerification(null),
    };
}
