import { ApiProperty } from '@nestjs/swagger';
import {
    CycleInterventionTechnicienResponseDto,
    ZoneInterventionTechnicienResponseDto,
} from './technicien-interventions-response.dto';

// Fiche d'une intervention pour son technicien (US-02 « Ouvrir la fiche de mon
// intervention 2.0 », RG10). Ni paiement ni journée : la fiche ne s'ouvre que
// sur une Planifiée, et le planning est l'affaire de l'admin.

// Téléphone et e-mail : les boutons Appeler et Mail (RG11)
export class ClientInterventionTechnicienDetailResponseDto {
    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;

    @ApiProperty({ example: '0610202030' })
    telephone!: string;

    @ApiProperty()
    email!: string;
}

// Coordonnées comprises : le bouton Itinéraire (RG11)
export class AdresseInterventionTechnicienResponseDto {
    @ApiProperty({ nullable: true, type: String })
    numero!: string | null;

    @ApiProperty()
    rue!: string;

    @ApiProperty()
    codePostal!: string;

    @ApiProperty()
    ville!: string;

    @ApiProperty()
    latitude!: number;

    @ApiProperty()
    longitude!: number;
}

export class PhotoInterventionTechnicienResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    url!: string;
}

export class InterventionTechnicienDetailResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ example: 'Révision complète' })
    forfait!: string;

    @ApiProperty({
        type: ZoneInterventionTechnicienResponseDto,
        nullable: true,
    })
    zone!: ZoneInterventionTechnicienResponseDto | null;

    @ApiProperty({ type: ClientInterventionTechnicienDetailResponseDto })
    client!: ClientInterventionTechnicienDetailResponseDto;

    @ApiProperty({ example: '2026-06-02T07:00:00.000Z' })
    debut!: string;

    // Début + N créneaux de 30 min : la durée arrondie, comme partout
    @ApiProperty({ example: '2026-06-02T08:00:00.000Z' })
    fin!: string;

    @ApiProperty({ type: AdresseInterventionTechnicienResponseDto })
    adresse!: AdresseInterventionTechnicienResponseDto;

    @ApiProperty({ type: CycleInterventionTechnicienResponseDto })
    cycle!: CycleInterventionTechnicienResponseDto;

    // Prix figé à la réservation
    @ApiProperty({ example: 59 })
    prix!: number;

    // Ce que le client a joint : null et [] quand il n'y a rien (l'écran
    // masque alors l'emplacement)
    @ApiProperty({ nullable: true, type: String })
    commentaireClient!: string | null;

    @ApiProperty({ type: [PhotoInterventionTechnicienResponseDto] })
    photosClient!: PhotoInterventionTechnicienResponseDto[];

    // Commentaire partagé en entier, lignes de l'admin et du système
    // comprises, le plus récent en tête (tel qu'il est stocké)
    @ApiProperty({ nullable: true, type: String })
    commentairePartage!: string | null;

    // « (Technicien) Déclarer une intervention réalisée 2.0 », RG2 : vrai
    // dès que l'heure de début est passée. L'écran active « Déclarer
    // réalisée » d'après ce champ, sans comparer lui-même les heures.
    @ApiProperty()
    declarable!: boolean;
}
