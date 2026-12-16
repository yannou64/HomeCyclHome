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
    minutesDuJour,
} from '../../../shared/domain/jour-travail';
import type { GetHorairesQueryDto } from '../dto/input/get-horaires-query.dto';
import type {
    GrilleHorairesResponseDto,
    HorairesDisponiblesResponseDto,
} from '../dto/output/horaires-disponibles-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';

/** RG4 : du lendemain (J+1) au 30ᵉ jour (J+30) inclus. */
const PREMIER_JOUR = 1;
const DERNIER_JOUR = 30;

/** 510 minutes → « 08:30 » */
function heureDeLaGrille(minutes: number): string {
    const heures = String(Math.floor(minutes / 60)).padStart(2, '0');
    const reste = String(minutes % 60).padStart(2, '0');
    return `${heures}:${reste}`;
}

/**
 * RG15 : bornes de la grille du calendrier, communes à tous les jours. Le
 * plus petit début (en minutes d'horloge de Paris, quel que soit le jour) est
 * arrondi à l'heure inférieure, la plus grande fin à l'heure supérieure :
 * 8h30 → 8h00, 16h30 → 17h00, et une heure pleine reste telle quelle
 * (17h00 → 17h00). Aucun horaire : pas de grille, le calendrier n'est pas
 * affiché (RG18).
 *
 * Exportée pour la création par l'admin, qui suit la même règle (RG5 de
 * « (Admin) Créer une intervention 2.0 ») : même module, donc la règle reste
 * dans le use case qui l'a introduite (Backend/CLAUDE.md, section 3).
 *
 * Une fin ne tombe jamais à minuit (que minutesDuJour lirait 0) : un bloc
 * finit par un créneau de déplacement, qui commence au plus tard à 23h30.
 */
export function bornesGrille(
    horaires: { debut: Date; fin: Date }[],
): GrilleHorairesResponseDto | null {
    if (horaires.length === 0) return null;
    const debuts = horaires.map((h) => minutesDuJour(h.debut));
    const fins = horaires.map((h) => minutesDuJour(h.fin));
    return {
        debut: heureDeLaGrille(Math.floor(Math.min(...debuts) / 60) * 60),
        fin: heureDeLaGrille(Math.ceil(Math.max(...fins) / 60) * 60),
    };
}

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
        // (CA17), et les bornes de la grille (CA23). Aucun horaire : liste
        // vide et pas de grille, le tunnel affiche le message de RG18 (CA19).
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
