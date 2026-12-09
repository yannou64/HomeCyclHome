import { apiClient } from '../../../shared/services/apiClient';
import type {
    DeclarationPayload,
    FicheInterventionTechnicien,
    MesInterventionsTechnicien,
    MiseEnConflitPayload,
    SaisieDeclaration,
} from '../types/technicienIntervention.types';

export const technicienInterventionsService = {
    /** Mes interventions planifiées, déjà classées en trois sections. */
    async getMesInterventions(): Promise<MesInterventionsTechnicien> {
        const r = await apiClient.get<MesInterventionsTechnicien>(
            '/technicien/interventions',
        );
        return r.data;
    },

    /** Fiche d'une de mes interventions (409 si elle n'est plus planifiée). */
    async getFiche(id: string): Promise<FicheInterventionTechnicien> {
        const r = await apiClient.get<FicheInterventionTechnicien>(
            `/technicien/interventions/${id}`,
        );
        return r.data;
    },

    /** Prix figé et modes de paiement de l'écran « Déclarer le paiement ». */
    async getSaisieDeclaration(id: string): Promise<SaisieDeclaration> {
        const r = await apiClient.get<SaisieDeclaration>(
            `/technicien/interventions/${id}/declaration`,
        );
        return r.data;
    },

    /** Vérifie la saisie avant la confirmation, sans rien enregistrer. */
    async verifierDeclaration(
        id: string,
        payload: DeclarationPayload,
    ): Promise<void> {
        await apiClient.post(
            `/technicien/interventions/${id}/declaration/verification`,
            payload,
        );
    },

    /** Déclare l'intervention réalisée : statut, paiement et trace. */
    async declarer(id: string, payload: DeclarationPayload): Promise<void> {
        await apiClient.post(
            `/technicien/interventions/${id}/declaration`,
            payload,
        );
    },

    /** Annule l'intervention ou signale un problème : elle passe En conflit. */
    async mettreEnConflit(
        id: string,
        payload: MiseEnConflitPayload,
    ): Promise<void> {
        await apiClient.post(
            `/technicien/interventions/${id}/conflit`,
            payload,
        );
    },
};
