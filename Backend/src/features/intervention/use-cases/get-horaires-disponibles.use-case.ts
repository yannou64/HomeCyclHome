import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { blocsPossibles } from '../../../shared/domain/blocs';
import { unHoraireParHeure } from '../../../shared/domain/horaires';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
} from '../../../shared/domain/jour-travail';
import type { GetHorairesQueryDto } from '../dto/input/get-horaires-query.dto';
import type { HorairesDisponiblesResponseDto } from '../dto/output/horaires-disponibles-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';

/** RG4 : du lendemain (J+1) au 30ᵉ jour (J+30) inclus. */
const PREMIER_JOUR = 1;
const DERNIER_JOUR = 30;

/**
 * Calcule les horaires proposables pour un forfait dans une zone (US-02
 * « Calculer et proposer les horaires disponibles 2.0 »). Route publique
 * (RG1) : la zone et le forfait sont revérifiés ici, car la route peut être
 * appelée directement, sans passer par le tunnel (RG2, RG3).
 */
@Injectable()
export class GetHorairesDisponiblesUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute({
        zoneId,
        forfaitId,
    }: GetHorairesQueryDto): Promise<HorairesDisponiblesResponseDto> {
        // Une seule lecture de l'horloge : le prix actif et la période
        // portent sur le même instant
        const maintenant = new Date();

        // RG2 : zone existante et active (CA02)
        const zone = await this.repo.trouverZone(zoneId);
        if (!zone) throw new NotFoundException('Zone introuvable.');
        if (!zone.isActive) {
            throw new BadRequestException('Cette zone n’est plus desservie.');
        }

        // RG3 : forfait existant, actif, tarifé aujourd'hui, de durée > 0 (CA03)
        const forfait = await this.repo.trouverForfait(forfaitId, maintenant);
        if (!forfait) throw new NotFoundException('Forfait introuvable.');
        if (
            !forfait.isActif ||
            !forfait.prixActifId ||
            !(forfait.dureeMinutes > 0)
        ) {
            throw new BadRequestException(
                'Ce forfait n’est pas disponible à la réservation.',
            );
        }

        // RG4 : la période est fixée ici, en jours de Paris, jamais en UTC
        // (CA04). La lecture va du premier jour à 0h00 au lendemain du
        // dernier jour à 0h00, exclu : le dernier jour est compris en entier.
        const jourCourant = aujourdHui(maintenant);
        const premierJour = ajouterJours(jourCourant, PREMIER_JOUR);
        const dernierJour = ajouterJours(jourCourant, DERNIER_JOUR);
        const creneaux = await this.repo.trouverCreneauxDeLaZone(
            zoneId,
            instantDuJour(premierJour, 0),
            instantDuJour(ajouterJours(dernierJour, 1), 0),
        );

        // RG5 à RG12 : les blocs possibles, triés par heure de début (CA18).
        // RG6 (CA20) en découle : un bloc n'existe que sur des créneaux lus.
        const blocs = blocsPossibles(creneaux, zoneId, forfait.dureeMinutes);
        // RG13, RG14 : un horaire par heure, technicien le moins chargé
        const retenus = unHoraireParHeure(blocs, creneaux);

        // RG15, RG16 : début et fin arrondie seulement, jamais le technicien
        // (CA17). Aucun horaire : liste vide, le tunnel affiche le message
        // de RG18 (CA19).
        return {
            periode: { debut: premierJour, fin: dernierJour },
            horaires: retenus.map((b) => ({
                debut: b.debut.toISOString(),
                fin: b.fin.toISOString(),
            })),
        };
    }
}
