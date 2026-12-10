import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import {
    blocsAVenir,
    blocsPossibles,
    finArrondie,
} from '../../../shared/domain/blocs';
import { unHoraireParHeure } from '../../../shared/domain/horaires';
import {
    dateEtHeure,
    entreeCommentaire,
} from '../../../shared/domain/commentaire-partage';
import {
    ajouterJours,
    aujourdHui,
    instantDuJour,
    jourTravail,
} from '../../../shared/domain/jour-travail';
import { EmailService } from '../../email/email.service';
import type { CreerInterventionPourClientDto } from '../dto/input/creer-intervention-pour-client.dto';
import type { InterventionReserveeResponseDto } from '../dto/output/intervention-reservee-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
    type ReservationBloc,
} from '../repositories/interventions.repository.interface';
import {
    chevauche,
    envoyerConfirmationAuMieux,
    horaireIndisponible,
} from './confirmer-reservation.use-case';
import { controlerDemandeCreation } from './verifier-demande-creation.use-case';

/** RG6 : d'aujourd'hui (J+0) au 30ᵉ jour (J+30) inclus. */
const DERNIER_JOUR = 30;

/**
 * Confirme une intervention créée par l'admin pour un client (US-03
 * « Confirmer l'intervention pour le client 2.0 »). Toutes les règles sont
 * rejouées (RG11), puis l'écriture est atomique et conditionnelle (RG12) :
 * même transaction que la réservation du client, avec les traces de RG13.
 */
@Injectable()
export class CreerInterventionPourClientUseCase {
    private readonly logger = new Logger(
        CreerInterventionPourClientUseCase.name,
    );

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
        dto: CreerInterventionPourClientDto,
    ): Promise<InterventionReserveeResponseDto> {
        const maintenant = new Date();
        const debut = new Date(dto.debut);

        // --- 1. Gardes, sans aucune écriture ---

        // Client, adresse et cycle du client (CA06), forfait actif et tarifé
        // (CA07), zone déduite de l'adresse : le contrôle de l'US-01
        const { client, forfait, zoneId } = await controlerDemandeCreation(
            this.repo,
            dto,
            maintenant,
        );

        // Écart du 10/12/2026 : l'intervention d'origine doit être celle du
        // même client ; son statut, lui, n'est pas exigé
        if (dto.interventionEnConflitId) {
            const ancienne = await this.repo.trouverInterventionAReprendre(
                dto.interventionEnConflitId,
            );
            if (!ancienne) {
                throw new NotFoundException(
                    'Intervention d’origine introuvable.',
                );
            }
            if (ancienne.clientId !== client.id) {
                throw new BadRequestException(
                    'L’intervention d’origine appartient à un autre client.',
                );
            }
        }

        // RG8 : pas de limite de trois (CA03). RG9 : pas de chevauchement
        // avec une intervention Planifiée du client (CA04) ; l'ancienne, En
        // conflit, n'est pas lue (CA05)
        const fin = finArrondie(debut, forfait.dureeMinutes);
        const planifiees = await this.repo.listerPlanifieesDuClient(client.id);
        if (planifiees.some((p) => chevauche(debut, fin, p))) {
            throw new ConflictException({
                message: 'Cet horaire chevauche une intervention du client.',
                code: 'CHEVAUCHEMENT',
            });
        }

        // --- 2. Rejeu du calcul des horaires (RG11) ---

        // RG6 : d'aujourd'hui au 30ᵉ jour, en jours de Paris
        const jour = jourTravail(debut);
        const jourCourant = aujourdHui(maintenant);
        if (
            jour < jourCourant ||
            jour > ajouterJours(jourCourant, DERNIER_JOUR)
        ) {
            throw horaireIndisponible();
        }
        // Les créneaux du seul jour demandé : un bloc ne sort pas de sa
        // journée, la charge se compte sur la journée
        const creneaux = await this.repo.trouverCreneauxDeLaZone(
            zoneId,
            instantDuJour(jour, 0),
            instantDuJour(ajouterJours(jour, 1), 0),
        );
        // Même calcul que les horaires de l'US-02 : bloc entier à venir
        // (CA08), technicien le moins chargé à cet instant (CA09)
        const bloc = unHoraireParHeure(
            blocsAVenir(
                blocsPossibles(creneaux, zoneId, forfait.dureeMinutes),
                maintenant,
            ),
            creneaux,
        ).find((b) => b.debut.getTime() === debut.getTime());
        if (!bloc) throw horaireIndisponible();

        // --- 3. Écriture atomique et conditionnelle (RG12, RG13) ---

        const traces: NonNullable<ReservationBloc['traces']> = {
            // CA13
            nouvelle: entreeCommentaire(
                maintenant,
                'Système',
                "Intervention créée par l'admin.",
            ),
        };
        if (dto.interventionEnConflitId) {
            // CA14 : la date et l'heure de la nouvelle intervention
            traces.ancienne = {
                interventionId: dto.interventionEnConflitId,
                entree: entreeCommentaire(
                    maintenant,
                    'Système',
                    `Nouvelle intervention créée pour le ${dateEtHeure(debut)}.`,
                ),
            };
        }

        const resultat = await this.repo.reserverBloc({
            clientId: client.id,
            technicienId: bloc.technicienId,
            prixId: forfait.prixActifId, // RG10 : le prix actif, même depuis un conflit
            dureeMinutes: forfait.dureeMinutes,
            datePrevue: debut,
            commentaire: dto.commentaire?.trim() || null,
            cycle: { cycleId: dto.cycleId },
            adresse: { adresseId: dto.adresseId },
            creneauxIntervention: bloc.creneauxIntervention,
            deplacements: [
                bloc.deplacementAvant.creneauId,
                bloc.deplacementApres.creneauId,
            ],
            traces,
        });
        // Un créneau a changé entre la lecture et l'écriture : rien n'est
        // enregistré, l'admin choisit un autre horaire (CA08, CA11)
        if (!resultat.ok) throw horaireIndisponible();

        // --- 4. E-mail au client, au mieux (RG14, CA17) ---
        await envoyerConfirmationAuMieux(
            { repo: this.repo, email: this.email, logger: this.logger },
            client.id,
            resultat.interventionId,
            debut,
            fin,
        );

        // RG15 : l'ancienne reste En conflit (CA18), l'admin l'annulera
        return {
            id: resultat.interventionId,
            statut: 'Planifiee',
            debut: debut.toISOString(),
            fin: fin.toISOString(),
        };
    }
}
