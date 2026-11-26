import { NotFoundException, Injectable, Inject } from '@nestjs/common';
import {
    ZONES_REPO,
    type IZonesRepository,
} from '../repositories/zones.repository.interface';
import type { CheckZoneResponseDto } from '../dto/output/check-zone-response.dto';
import { zoneContenant } from '../../../shared/domain/couverture-zone';

@Injectable()
export class CheckZoneUseCase {
    constructor(@Inject(ZONES_REPO) private readonly repo: IZonesRepository) {}

    async execute(
        latitude: number,
        longitude: number,
    ): Promise<CheckZoneResponseDto> {
        const zones = await this.repo.findAllActive();

        // Ray casting : règle partagée avec la confirmation de la réservation
        const zone = zoneContenant(zones, { latitude, longitude });
        if (zone) return { zoneId: zone.id, nomZone: zone.nomZone };

        throw new NotFoundException(
            "Aucune zone n'a été trouvée pour cette adresse",
        );
    }
}
