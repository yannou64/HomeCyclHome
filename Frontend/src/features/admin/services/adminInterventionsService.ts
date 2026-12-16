import { apiClient } from '../../../shared/services/apiClient';
import type {
    AdminInterventionDetail,
    CommentairePartage,
    CompteursInterventions,
    ControlePaiement,
    ControlePaiementPayload,
    GetAdminInterventionsParams,
    InterventionStatut,
    ModifierStatutPayload,
    PaginatedAdminInterventions,
    SaisiePaiement,
    StatutsPermis,
} from '../types/adminIntervention.types';
import type {
    ClientCreation,
    CreerInterventionPourClientPayload,
    DemandeCreationPayload,
    DonneesClientCreation,
    ForfaitCreation,
    InterventionCreee,
    PreremplissageCreation,
} from '../types/creationIntervention.types';
import type { HorairesDisponibles } from '../../../shared/types/horaire.types';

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

    // « Contrôler le paiement » : la correction du paiement (US-01), un
    // geste distinct de la clôture (écart E1 du 15/12/2026)
    async controlerPaiement(
        id: string,
        payload: ControlePaiementPayload,
    ): Promise<ControlePaiement> {
        const r = await apiClient.patch<ControlePaiement>(
            `/admin/interventions/${id}/controle`,
            payload,
        );
        return r.data;
    },

    // Le bouton « Clôturer » (US-02) : 204, sans corps. La justification,
    // saisie dans la fenêtre ouverte en cas d'écart, est exigée par le
    // serveur, qui calcule l'écart sur le montant enregistré (RG8)
    async cloturer(id: string, justification?: string): Promise<void> {
        await apiClient.post(`/admin/interventions/${id}/cloture`, {
            justification,
        });
    },

    // Le bouton « Dé-clôturer » (US-03) : 204, sans corps
    async rouvrir(id: string): Promise<void> {
        await apiClient.delete(`/admin/interventions/${id}/cloture`);
    },

    // --- « Créer une intervention pour un client » ---

    // Clients actifs dont le nom, le prénom, l'e-mail ou le téléphone
    // contient `recherche` (2 caractères minimum, revérifié par l'API)
    async rechercherClients(recherche: string): Promise<ClientCreation[]> {
        const r = await apiClient.get<ClientCreation[]>(
            '/admin/interventions/creation/clients',
            { params: { recherche } },
        );
        return r.data;
    },

    // Le client choisi, ses adresses et ses cycles
    async getDonneesClient(clientId: string): Promise<DonneesClientCreation> {
        const r = await apiClient.get<DonneesClientCreation>(
            `/admin/interventions/creation/clients/${clientId}`,
        );
        return r.data;
    },

    // Formulaire prérempli depuis une intervention en conflit
    async getPreremplissage(id: string): Promise<PreremplissageCreation> {
        const r = await apiClient.get<PreremplissageCreation>(
            `/admin/interventions/${id}/preremplissage`,
        );
        return r.data;
    },

    // Forfaits proposables : la liste du tunnel de réservation (actifs et
    // tarifés), une seule définition côté serveur
    async getForfaitsProposables(): Promise<ForfaitCreation[]> {
        const r = await apiClient.get<ForfaitCreation[]>('/forfaits');
        return r.data;
    },

    // Horaires d'aujourd'hui au 30ᵉ jour pour la demande, sans technicien
    async getHorairesCreation(
        demande: DemandeCreationPayload,
    ): Promise<HorairesDisponibles> {
        const r = await apiClient.get<HorairesDisponibles>(
            '/admin/interventions/creation/horaires',
            { params: demande },
        );
        return r.data;
    },

    // Confirme l'intervention (201) ; 409 avec le code HORAIRE_INDISPONIBLE
    // si l'horaire a été pris entre-temps
    async creerPourClient(
        payload: CreerInterventionPourClientPayload,
    ): Promise<InterventionCreee> {
        const r = await apiClient.post<InterventionCreee>(
            '/admin/interventions',
            payload,
        );
        return r.data;
    },

    // Vérifie la demande avant l'horaire : 204, ou le motif du refus
    async verifierDemande(payload: DemandeCreationPayload): Promise<void> {
        await apiClient.post(
            '/admin/interventions/creation/verification',
            payload,
        );
    },
};
