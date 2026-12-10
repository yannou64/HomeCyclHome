import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import type {
    IAdminStatsRepository,
    ZoneActive,
} from './admin-stats.repository.interface';

@Injectable()
export class AdminStatsPrismaRepository implements IAdminStatsRepository {
    constructor(private readonly prisma: PrismaService) {}

    async trouverZonesActives(): Promise<ZoneActive[]> {
        // Le filtre is_active est fait par la base : une zone inactive ne
        // remonte jamais jusqu'au calcul de l'alerte (RG6)
        const zones = await this.prisma.zone.findMany({
            where: { is_active: true },
            select: { id: true, nom_zone: true, couleur: true },
        });
        return zones.map((z) => ({
            id: z.id,
            nom: z.nom_zone,
            couleur: z.couleur,
        }));
    }

    compterTechniciensActifs(): Promise<number> {
        // Chiffre conservé tel qu'en V1 (RG9) : techniciens au compte actif
        return this.prisma.utilisateur.count({
            where: { role: 'technicien', is_actif: true },
        });
    }
}
