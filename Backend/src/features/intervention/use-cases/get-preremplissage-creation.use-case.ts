import {
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { zoneContenant } from '../../../shared/domain/couverture-zone';
import type { PreremplissageCreationResponseDto } from '../dto/output/preremplissage-creation-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { forfaitReservable } from './verifier-demande-creation.use-case';

/**
 * Préremplissage du formulaire de création depuis une intervention en conflit
 * (US-01 « Préparer une intervention pour un client 2.0 », RG3) : client,
 * adresse, cycle, forfait et commentaire du client (CA02). Chaque valeur est
 * revérifiée maintenant ; une valeur devenue invalide revient à null, le champ
 * reste vide, sans message (CA04).
 */
@Injectable()
export class GetPreremplissageCreationUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        interventionId: string,
    ): Promise<PreremplissageCreationResponseDto> {
        const maintenant = new Date();
        const lue =
            await this.repo.trouverInterventionAReprendre(interventionId);
        if (!lue) throw new NotFoundException('Intervention introuvable.');
        // Le déclencheur n'existe que sur la fiche d'une intervention en
        // conflit (actions de la fiche) : une requête directe est refusée
        if (lue.statut !== 'EnConflit') {
            throw new ConflictException(
                'Seule une intervention en conflit peut être reprise.',
            );
        }

        // Le client n'est jamais vide : il n'est pas modifiable (RG3)
        const client = await this.repo.trouverClientCreation(lue.clientId);
        if (!client) throw new NotFoundException('Client introuvable.');

        // Forfait : désactivé ou sans prix actif → vide
        const forfait = await this.repo.trouverForfait(
            lue.forfaitId,
            maintenant,
        );
        // Adresse : plus reliée au client, ou hors de toute zone active → vide
        const point = await this.repo.trouverAdresseDuClient(
            lue.adresseId,
            client.id,
        );
        const adresseValide =
            point !== null &&
            zoneContenant(await this.repo.trouverZonesActives(), point) !==
                null;
        // Cycle : plus au client → vide
        const cycleValide = await this.repo.cycleAppartientAuClient(
            lue.cycleId,
            client.id,
        );

        return {
            interventionId,
            client,
            adresseId: adresseValide ? lue.adresseId : null,
            cycleId: cycleValide ? lue.cycleId : null,
            forfaitId: forfaitReservable(forfait) ? lue.forfaitId : null,
            commentaireClient: lue.commentaireClient,
            dateOrigine: lue.datePrevue.toISOString(),
        };
    }
}
