import { ApiProperty } from '@nestjs/swagger';
import { CouleurZone as COULEURS_ZONE } from '../../../../generated/prisma/enums';
import type { CouleurZone } from '../../../../generated/prisma/enums';

// Fiche d'une intervention pour l'admin (US-02 « Consulter la fiche d'une
// intervention 2.0 ») : le client, le planning, le paiement et le commentaire
// partagé (RG10), puis les actions permises par le statut (RG12).

// Les actions que la fiche peut proposer ; chacune ouvre un autre cas
// d'utilisation de l'épique (désactivée à l'écran tant qu'il n'est pas livré,
// écart du 07/12/2026)
export const ACTIONS_FICHE = [
    'modifier-statut',
    'creer-intervention',
    'cloturer',
    'decocher-cloture',
] as const;
export type ActionFiche = (typeof ACTIONS_FICHE)[number];

class ClientFicheDto {
    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;

    @ApiProperty()
    telephone!: string;

    @ApiProperty()
    email!: string;
}

class CycleFicheDto {
    @ApiProperty({ description: 'Nom donné par le client' })
    libelle!: string;

    @ApiProperty()
    marque!: string;

    @ApiProperty()
    type!: string;
}

class PhotoFicheDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    url!: string;
}

class AdresseFicheDto {
    @ApiProperty({ nullable: true, type: String })
    numero!: string | null;

    @ApiProperty()
    rue!: string;

    @ApiProperty()
    codePostal!: string;

    @ApiProperty()
    ville!: string;

    // Pour placer l'adresse sur la carte
    @ApiProperty()
    latitude!: number;

    @ApiProperty()
    longitude!: number;
}

class ZoneFicheDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    nom!: string;

    // Le nom de la zone s'affiche dans sa couleur (écart W4 du 07/12/2026),
    // gris clair si elle est inactive : l'écran applique couleurAffichee
    @ApiProperty({ enum: COULEURS_ZONE })
    couleur!: CouleurZone;

    @ApiProperty()
    isActive!: boolean;
}

class TechnicienFicheDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;
}

class CreneauFicheDto {
    @ApiProperty()
    id!: string;

    // Minutes d'horloge à Paris (510 = 8h30) : même format que les journées
    // du planning, pour la même frise
    @ApiProperty({ description: "Minutes d'horloge à Paris (510 = 8h30)" })
    debut!: number;

    @ApiProperty({ enum: ['Libre', 'InterventionReservee', 'Deplacement'] })
    statut!: 'Libre' | 'InterventionReservee' | 'Deplacement';
}

class JourneeFicheDto {
    @ApiProperty({ description: 'Jour de Paris, AAAA-MM-JJ' })
    date!: string;

    // Le seul bloc de l'intervention consultée : ses créneaux réservés et les
    // deux déplacements qui l'encadrent (RG10, écart du 07/12/2026)
    @ApiProperty({ type: () => [CreneauFicheDto] })
    creneaux!: CreneauFicheDto[];
}

class PlanningFicheDto {
    // Null quand l'intervention n'a plus de créneau (écart du 07/12/2026)
    @ApiProperty({ nullable: true, type: () => ZoneFicheDto })
    zone!: ZoneFicheDto | null;

    @ApiProperty({ type: () => AdresseFicheDto })
    adresse!: AdresseFicheDto;

    @ApiProperty({ type: () => TechnicienFicheDto })
    technicien!: TechnicienFicheDto;

    // RG11 : En conflit sans créneau, ou Annulée
    @ApiProperty()
    plusDeCreneau!: boolean;

    @ApiProperty({ nullable: true, type: () => JourneeFicheDto })
    journee!: JourneeFicheDto | null;
}

class PaiementFicheDto {
    @ApiProperty()
    montantEncaisse!: number;

    @ApiProperty()
    dateEncaissement!: string;

    @ApiProperty()
    modePaiement!: string;
}

export class AdminInterventionDetailResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ enum: ['Planifiee', 'Realisee', 'Annulee', 'EnConflit'] })
    statut!: 'Planifiee' | 'Realisee' | 'Annulee' | 'EnConflit';

    @ApiProperty({ description: 'Vrai si la date de clôture est renseignée' })
    cloturee!: boolean;

    // RG10 : la date de clôture, affichée dans le bloc paiement (écart du
    // 07/12/2026) ; null tant que l'intervention n'est pas clôturée
    @ApiProperty({ type: String, nullable: true })
    dateCloture!: string | null;

    // RG10 : la date de réservation, sous le titre (écart W1)
    @ApiProperty({ description: 'Date de création de l’intervention' })
    dateReservation!: string;

    @ApiProperty()
    dateDebut!: string;

    @ApiProperty({ description: 'Durée figée à la réservation' })
    dureeMinutes!: number;

    // --- Client ---
    @ApiProperty({ type: () => ClientFicheDto })
    client!: ClientFicheDto;

    @ApiProperty()
    forfaitNom!: string;

    @ApiProperty({ type: () => CycleFicheDto })
    cycle!: CycleFicheDto;

    @ApiProperty({ nullable: true, type: String })
    commentaireClient!: string | null;

    @ApiProperty({ type: () => [PhotoFicheDto] })
    photosClient!: PhotoFicheDto[];

    // RG10 : les photos jointes par le technicien, séparées de celles du
    // client (écart W2)
    @ApiProperty({ type: () => [PhotoFicheDto] })
    photosTechnicien!: PhotoFicheDto[];

    // --- Planning ---
    @ApiProperty({ type: () => PlanningFicheDto })
    planning!: PlanningFicheDto;

    // --- Paiement ---
    @ApiProperty({ description: 'Prix figé à la réservation' })
    prixFige!: number;

    // Null tant que le technicien n'a rien déclaré
    @ApiProperty({ nullable: true, type: () => PaiementFicheDto })
    paiement!: PaiementFicheDto | null;

    // RG5 : montant encaissé différent du prix figé ; jamais sans paiement
    @ApiProperty()
    ecartMontant!: boolean;

    // --- Commentaire partagé (commentaire_technicien), en entier ---
    @ApiProperty({ nullable: true, type: String })
    commentairePartage!: string | null;

    @ApiProperty({ enum: ACTIONS_FICHE, isArray: true })
    actions!: ActionFiche[];
}

/**
 * Fiche telle que le repository la lit : tout, sauf ce que le use case
 * calcule (marqueur d'écart, « plus de créneau », actions).
 */
export type FicheIntervention = Omit<
    AdminInterventionDetailResponseDto,
    'ecartMontant' | 'actions' | 'planning'
> & {
    planning: Omit<PlanningFicheDto, 'plusDeCreneau'>;
};
