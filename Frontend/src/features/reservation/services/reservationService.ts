import { apiClient } from '../../../shared/services/apiClient';
import type { ZoneInfo } from '../../../app/providers/reservationContext/types/reservation.types';
import type { Forfait } from '../types/forfait.types';
import type { HorairesDisponibles } from '../../../shared/types/horaire.types';

export const reservationService = {
    async checkZone(latitude: number, longitude: number): Promise<ZoneInfo> {
        const r = await apiClient.post<ZoneInfo>('/zones/check', {
            latitude,
            longitude,
        });
        return r.data;
    },

    async getForfaits(): Promise<Forfait[]> {
        const r = await apiClient.get<Forfait[]>('/forfaits');
        return r.data;
    },

    // Route publique : le tunnel propose des horaires avant toute connexion.
    // Le forfait est transmis par son id : le serveur relit sa durée (RG3).
    async getHoraires(
        zoneId: string,
        forfaitId: string,
    ): Promise<HorairesDisponibles> {
        const r = await apiClient.get<HorairesDisponibles>('/horaires', {
            params: { zoneId, forfaitId },
        });
        return r.data;
    },
};
