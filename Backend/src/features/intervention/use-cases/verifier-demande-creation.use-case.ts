import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { zoneContenant } from '../../../shared/domain/couverture-zone';
import type { VerifierDemandeCreationDto } from '../dto/input/verifier-demande-creation.dto';
import type { ClientCreationResponseDto } from '../dto/output/client-creation-response.dto';
import {
    INTERVENTIONS_REPO,
    type ForfaitReservation,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';

/** Une demande contrôlée : ce que les étapes suivantes réutilisent. */
export type DemandeControlee = {
    client: ClientCreationResponseDto;
    forfait: ForfaitReservation & { prixActifId: string };
    zoneId: string; // déduite de l'adresse, jamais reçue de l'écran
};

/**
 * Un forfait se propose s'il est actif, tarifé à cet instant et de durée
 * positive : même définition que la réservation du client (RG3 de
 * « Réserver »). Lue aussi par le préremplissage (RG3 de la création).
 */
export function forfaitReservable(
    forfait: ForfaitReservation | null,
): forfait is ForfaitReservation & { prixActifId: string } {
    return (
        forfait !== null &&
        forfait.isActif &&
        forfait.prixActifId !== null &&
        forfait.dureeMinutes > 0
    );
}

/**
 * Contrôle d'une demande de création par l'admin (« (Admin) Créer une
 * intervention pour un client 2.0 ») : un seul endroit, lu par la
 * vérification (US-01), le calcul des horaires (US-02) et la confirmation
 * (US-03), qui rejoue toutes les règles (RG11).
 */
export async function controlerDemandeCreation(
    repo: IInterventionsRepository,
    demande: VerifierDemandeCreationDto,
    maintenant: Date,
): Promise<DemandeControlee> {
    // RG2 : seulement un client existant
    const client = await repo.trouverClientCreation(demande.clientId);
    if (!client) throw new NotFoundException('Client introuvable.');

    // RG4 : l'adresse et le cycle sont ceux du client. Ceux d'un autre client
    // répondent comme s'ils n'existaient pas (CA11), comme à la réservation.
    const point = await repo.trouverAdresseDuClient(
        demande.adresseId,
        client.id,
    );
    if (!point) throw new NotFoundException('Adresse introuvable.');
    if (!(await repo.cycleAppartientAuClient(demande.cycleId, client.id))) {
        throw new NotFoundException('Cycle introuvable.');
    }

    // Forfait proposable à cet instant (CA13 pour la liste, rejoué ici)
    const forfait = await repo.trouverForfait(demande.forfaitId, maintenant);
    if (!forfait) throw new NotFoundException('Forfait introuvable.');
    if (!forfaitReservable(forfait)) {
        throw new BadRequestException(
            'Ce forfait n’est pas disponible à la réservation.',
        );
    }

    // CA14 : l'adresse doit être dans une zone active (ray casting)
    const zone = zoneContenant(await repo.trouverZonesActives(), point);
    if (!zone) {
        throw new BadRequestException(
            'Cette adresse n’est pas dans une zone desservie.',
        );
    }

    return { client, forfait, zoneId: zone.id };
}

/**
 * Vérifie la demande avant de passer à l'horaire (US-01 « Préparer une
 * intervention pour un client 2.0 », étape « Vérifier la zone » de la
 * séquence). Aucune écriture : une exception si la demande est refusée.
 */
@Injectable()
export class VerifierDemandeCreationUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(demande: VerifierDemandeCreationDto): Promise<void> {
        await controlerDemandeCreation(this.repo, demande, new Date());
    }
}
