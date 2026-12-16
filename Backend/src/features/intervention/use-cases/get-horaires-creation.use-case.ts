import { Inject, Injectable } from '@nestjs/common';
import { blocsAVenir, blocsPossibles } from '../../../shared/domain/blocs';
import { unHoraireParHeure } from '../../../shared/domain/horaires';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
} from '../../../shared/domain/jour-travail';
import type { GetHorairesCreationQueryDto } from '../dto/input/get-horaires-creation-query.dto';
import type { HorairesDisponiblesResponseDto } from '../dto/output/horaires-disponibles-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { bornesGrille } from './get-horaires-disponibles.use-case';
import { controlerDemandeCreation } from './verifier-demande-creation.use-case';

/** RG6 : d'aujourd'hui (J+0) au 30ᵉ jour (J+30) inclus. */
const DERNIER_JOUR = 30;

/**
 * Horaires proposés à l'admin pour un client (US-02 « Choisir un horaire
 * pour le client 2.0 »). Même calcul que la réservation du client (RG5), à
 * trois différences près : la période commence aujourd'hui, le bloc entier
 * doit être à venir (RG6), et la limite de trois interventions planifiées ne
 * s'applique pas (RG8) : elle n'est donc pas lue.
 */
@Injectable()
export class GetHorairesCreationUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        demande: GetHorairesCreationQueryDto,
    ): Promise<HorairesDisponiblesResponseDto> {
        // Une seule lecture de l'horloge : prix actif, période et « à venir »
        // portent sur le même instant
        const maintenant = new Date();

        // Demande revérifiée (US-01) ; la zone vient de l'adresse
        const { forfait, zoneId } = await controlerDemandeCreation(
            this.repo,
            demande,
            maintenant,
        );

        // CA01 : la période en jours de Paris, jamais en UTC. La lecture va
        // d'aujourd'hui à 0h00 au lendemain du 30ᵉ jour à 0h00, exclu.
        const premierJour = aujourdHui(maintenant);
        const dernierJour = ajouterJours(premierJour, DERNIER_JOUR);
        const creneaux = await this.repo.trouverCreneauxDeLaZone(
            zoneId,
            instantDuJour(premierJour, 0),
            instantDuJour(ajouterJours(dernierJour, 1), 0),
        );

        // RG5 : les blocs possibles ; CA02, CA04 : seulement les blocs
        // entiers à venir, filtrés AVANT le choix du technicien, pour qu'un
        // bloc commencé ne masque pas celui d'un autre technicien à la même
        // heure ; puis un horaire par heure, le moins chargé
        const retenus = unHoraireParHeure(
            blocsAVenir(
                blocsPossibles(creneaux, zoneId, forfait.dureeMinutes),
                maintenant,
            ),
            creneaux,
        );

        // CA07 : début et fin seulement, jamais le technicien (RG7) ; les
        // bornes de la grille suivent la règle de la réservation (RG5)
        return {
            periode: { debut: premierJour, fin: dernierJour },
            horaires: retenus.map((b) => ({
                debut: b.debut.toISOString(),
                fin: b.fin.toISOString(),
            })),
            grille: bornesGrille(retenus),
        };
    }
}
