import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { blocsPossibles, finArrondie } from '../../../shared/domain/blocs';
import { unHoraireParHeure } from '../../../shared/domain/horaires';
import {
    zoneContenant,
    type PointGps,
} from '../../../shared/domain/couverture-zone';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
    jourTravail,
} from '../../../shared/domain/jour-travail';
import { EmailService } from '../../email/email.service';
import type { CreateInterventionDto } from '../dto/input/create-intervention.dto';
import type { InterventionReserveeResponseDto } from '../dto/output/intervention-reservee-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
    type InterventionPlanifiee,
    type ReservationBloc,
} from '../repositories/interventions.repository.interface';
import { LIMITE_INTERVENTIONS_PLANIFIEES } from './get-limite-interventions.use-case';

// Message de la spec (CA09, CA17), et codes qui permettent au tunnel de
// réagir : retour au calendrier, lien vers ses interventions (écart du
// 26/11/2026, option A)
const HORAIRE_INDISPONIBLE = "Cet horaire n'est plus disponible";

/**
 * Confirme une réservation (US-04 « Confirmer la réservation 2.0 »). Toutes
 * les règles sont rejouées (RG22) : une requête directe ne peut pas réserver
 * un horaire que la consultation n'aurait pas proposé.
 */
@Injectable()
export class ConfirmerReservationUseCase {
    private readonly logger = new Logger(ConfirmerReservationUseCase.name);

    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
        @Inject(EmailService)
        private readonly email: Pick<
            EmailService,
            'sendInterventionConfirmationEmail'
        >,
    ) {}

    async execute(
        clientId: string,
        dto: CreateInterventionDto,
    ): Promise<InterventionReserveeResponseDto> {
        const maintenant = new Date();
        const debut = new Date(dto.debut);

        // --- 1. Gardes, sans aucune écriture ---

        // RG3 : forfait actif, tarifé à cet instant, de durée > 0 (CA11)
        const forfait = await this.repo.trouverForfait(
            dto.forfaitId,
            maintenant,
        );
        if (!forfait) throw new NotFoundException('Forfait introuvable.');
        if (
            !forfait.isActif ||
            !forfait.prixActifId ||
            !(forfait.dureeMinutes > 0)
        ) {
            throw new BadRequestException(
                'Ce forfait n’est plus disponible à la réservation.',
            );
        }

        // RG21 : cycle du client, ou nouveau cycle (CA12) ; adresse du
        // client, ou adresse autocomplétée (CA13)
        const cycle = await this.cycle(clientId, dto);
        const { adresse, point } = await this.adresse(clientId, dto);

        // RG2 : la zone est déduite de l'adresse, jamais reçue du client
        // (écart du 26/11/2026)
        const zone = zoneContenant(
            await this.repo.trouverZonesActives(),
            point,
        );
        if (!zone) {
            throw new BadRequestException(
                'Cette adresse n’est pas dans une zone desservie.',
            );
        }

        // RG19 (CA06) et RG20 (CA07, CA08)
        const planifiees = await this.repo.listerPlanifieesDuClient(clientId);
        if (planifiees.length >= LIMITE_INTERVENTIONS_PLANIFIEES) {
            throw new ConflictException({
                message: `Vous avez déjà ${LIMITE_INTERVENTIONS_PLANIFIEES} interventions planifiées : vous ne pouvez pas en réserver une nouvelle.`,
                code: 'LIMITE_ATTEINTE',
            });
        }
        const fin = finArrondie(debut, forfait.dureeMinutes);
        if (planifiees.some((p) => chevauche(debut, fin, p))) {
            throw new ConflictException({
                message: 'Cet horaire chevauche une de vos interventions.',
                code: 'CHEVAUCHEMENT',
            });
        }

        // --- 2. Rejeu du calcul (RG22) ---

        // RG4 : seulement du lendemain au 30ᵉ jour, en jours de Paris
        const jour = jourTravail(debut);
        const jourCourant = aujourdHui(maintenant);
        if (
            jour < ajouterJours(jourCourant, 1) ||
            jour > ajouterJours(jourCourant, 30)
        ) {
            throw horaireIndisponible();
        }
        // Les créneaux du seul jour demandé suffisent : un bloc ne sort pas
        // de sa journée (RG8), la charge se compte sur la journée (RG14)
        const creneaux = await this.repo.trouverCreneauxDeLaZone(
            zone.id,
            instantDuJour(jour, 0),
            instantDuJour(ajouterJours(jour, 1), 0),
        );
        // Même calcul que la consultation : l'horaire doit en sortir, avec
        // le technicien le moins chargé à cet instant (CA10, CA14)
        const bloc = unHoraireParHeure(
            blocsPossibles(creneaux, zone.id, forfait.dureeMinutes),
            creneaux,
        ).find((b) => b.debut.getTime() === debut.getTime());
        if (!bloc) throw horaireIndisponible();

        // --- 3. Écriture atomique et conditionnelle (RG23, RG24) ---

        const resultat = await this.repo.reserverBloc({
            clientId,
            technicienId: bloc.technicienId,
            prixId: forfait.prixActifId,
            dureeMinutes: forfait.dureeMinutes,
            datePrevue: debut,
            commentaire: dto.commentaire?.trim() || null,
            cycle,
            adresse,
            creneauxIntervention: bloc.creneauxIntervention,
            deplacements: [
                bloc.deplacementAvant.creneauId,
                bloc.deplacementApres.creneauId,
            ],
        });
        // Un créneau a changé entre la lecture et l'écriture : un autre client
        // est passé avant, la transaction est annulée (CA09, CA17)
        if (!resultat.ok) throw horaireIndisponible();

        // --- 4. E-mail, au mieux (RG25, CA19, CA20) ---
        await envoyerConfirmationAuMieux(
            { repo: this.repo, email: this.email, logger: this.logger },
            clientId,
            resultat.interventionId,
            debut,
            fin,
        );

        return {
            id: resultat.interventionId,
            statut: 'Planifiee',
            debut: debut.toISOString(),
            fin: fin.toISOString(),
        };
    }

    // CA12 : un cycle existant doit appartenir au client ; un nouveau cycle
    // exige une marque et un type qui existent. Son libellé (obligatoire en
    // base) est « Marque Type », modifiable ensuite dans « Mes cycles ».
    private async cycle(
        clientId: string,
        dto: CreateInterventionDto,
    ): Promise<ReservationBloc['cycle']> {
        if (dto.cycle.source === 'existing') {
            const cycleId = dto.cycle.cycleId!;
            // Le cycle d'un autre client répond comme s'il n'existait pas
            if (!(await this.repo.cycleAppartientAuClient(cycleId, clientId))) {
                throw new NotFoundException('Cycle introuvable.');
            }
            return { cycleId };
        }
        const { marqueId, typeCycleId } = dto.cycle;
        const libelles = await this.repo.trouverMarqueEtType(
            marqueId!,
            typeCycleId!,
        );
        if (!libelles) {
            throw new BadRequestException('Marque ou type de cycle inconnu.');
        }
        return {
            nouveau: {
                marqueId: marqueId!,
                typeCycleId: typeCycleId!,
                libelle: `${libelles.marque} ${libelles.type}`,
            },
        };
    }

    // CA13 : une adresse enregistrée doit être reliée au client ; une adresse
    // autocomplétée sera créée ou retrouvée dans la transaction. Renvoie aussi
    // sa position, d'où se déduit la zone (RG2).
    private async adresse(
        clientId: string,
        dto: CreateInterventionDto,
    ): Promise<{ adresse: ReservationBloc['adresse']; point: PointGps }> {
        const a = dto.adresse;
        if (a.source === 'saved') {
            const point = await this.repo.trouverAdresseDuClient(
                a.adresseId!,
                clientId,
            );
            if (!point) throw new NotFoundException('Adresse introuvable.');
            return { adresse: { adresseId: a.adresseId! }, point };
        }
        const point = { latitude: a.latitude!, longitude: a.longitude! };
        return {
            adresse: {
                nouvelle: {
                    numero: a.numero ?? null,
                    rue: a.rue!,
                    codePostal: a.codePostal!,
                    ville: a.ville!,
                    ...point,
                    googlePlaceId: a.googlePlaceId!,
                },
            },
            point,
        };
    }
}

/** Ce dont l'envoi de l'e-mail de confirmation a besoin. */
export type DependancesConfirmation = {
    repo: Pick<
        IInterventionsRepository,
        'trouverClient' | 'ajouterCommentaireSysteme'
    >;
    email: Pick<EmailService, 'sendInterventionConfirmationEmail'>;
    logger: Logger;
};

/**
 * Envoie l'e-mail de confirmation au client, au mieux. Son échec ne remet
 * pas l'intervention en cause (RG25 de « Réserver », RG14 de « Créer une
 * intervention pour un client ») : il est écrit dans le commentaire partagé,
 * visible par l'admin. Partagée par la réservation et la création par
 * l'admin.
 */
export async function envoyerConfirmationAuMieux(
    { repo, email, logger }: DependancesConfirmation,
    clientId: string,
    interventionId: string,
    debut: Date,
    fin: Date,
): Promise<void> {
    try {
        const client = await repo.trouverClient(clientId);
        if (!client) throw new Error('Client introuvable pour l’e-mail.');
        await email.sendInterventionConfirmationEmail(
            client.email,
            client.prenom,
            debut,
            fin,
        );
    } catch (err) {
        logger.warn(
            `E-mail de confirmation non envoyé (intervention ${interventionId}) : ${String(err)}`,
        );
        try {
            await repo.ajouterCommentaireSysteme(
                interventionId,
                entreeCommentaire(
                    new Date(),
                    'Système',
                    'Échec de l’envoi de l’e-mail de confirmation au client.',
                ),
            );
        } catch (errCommentaire) {
            // L'intervention est enregistrée : on ne la fait pas échouer
            logger.error(
                `Échec du signalement dans le commentaire partagé : ${String(errCommentaire)}`,
            );
        }
    }
}

export function horaireIndisponible(): ConflictException {
    return new ConflictException({
        message: HORAIRE_INDISPONIBLE,
        code: 'HORAIRE_INDISPONIBLE',
    });
}

/**
 * RG20, précisée par l'écart du 26/11/2026 : on compare les plages
 * d'intervention seules (début → fin arrondie, sans les déplacements), en
 * chevauchement strict. Deux interventions qui se touchent sont acceptées.
 * Reprise par la création d'une intervention par l'admin (RG9).
 */
export function chevauche(
    debut: Date,
    fin: Date,
    autre: InterventionPlanifiee,
): boolean {
    const autreDebut = autre.datePrevue.getTime();
    const autreFin = finArrondie(
        autre.datePrevue,
        autre.dureeMinutes,
    ).getTime();
    return debut.getTime() < autreFin && autreDebut < fin.getTime();
}
