import { apiClient } from '../../../shared/services/apiClient';
import type {
    AdminInterventionDetail,
    CommentairePartage,
    CompteursInterventions,
    GetAdminInterventionsParams,
    PaginatedAdminInterventions,
    StatutsPermis,
    ModifierStatutPayload,
    SaisiePaiement,
    InterventionStatut,
} from '../types/adminIntervention.types';

export const adminInterventionsService = {
    // Une page d'un onglet (20 par page, fixé par l'API)
    async getInterventions(
        params: GetAdminInterventionsParams,
    ): Promise<PaginatedAdminInterventions> {
        const r = await apiClient.get<PaginatedAdminInterventions>(
            '/admin/interventions',
            { params },
        );
        return r.data;
    },

    // Compteurs des onglets Conflits, Planifiés et À clôturer
    async getCompteurs(): Promise<CompteursInterventions> {
        const r = await apiClient.get<CompteursInterventions>(
            '/admin/interventions/compteurs',
        );
        return r.data;
    },

    // Fiche d'une intervention, avec ses actions permises
    async getInterventionDetail(id: string): Promise<AdminInterventionDetail> {
        const r = await apiClient.get<AdminInterventionDetail>(
            `/admin/interventions/${id}`,
        );
        return r.data;
    },

    // Ajout au commentaire partagé ; renvoie le commentaire à jour
    async ajouterCommentaire(
        id: string,
        texte: string,
    ): Promise<CommentairePartage> {
        const r = await apiClient.post<CommentairePartage>(
            `/admin/interventions/${id}/commentaires`,
            { texte },
        );
        return r.data;
    },

    // Statuts proposés depuis le statut actuel, et leurs exigences
    async getStatutsPermis(id: string): Promise<StatutsPermis> {
        const r = await apiClient.get<StatutsPermis>(
            `/admin/interventions/${id}/statuts-permis`,
        );
        return r.data;
    },

    // Applique une transition ; 409 si le statut a changé entre-temps
    async modifierStatut(
        id: string,
        payload: ModifierStatutPayload,
    ): Promise<{ statut: InterventionStatut }> {
        const r = await apiClient.patch<{ statut: InterventionStatut }>(
            `/admin/interventions/${id}/statut`,
            payload,
        );
        return r.data;
    },

    // Valeurs préremplies du paiement d'un passage en Réalisée
    async getSaisiePaiement(id: string): Promise<SaisiePaiement> {
        const r = await apiClient.get<SaisiePaiement>(
            `/admin/interventions/${id}/saisie-paiement`,
        );
        return r.data;
    },
};
