import { ApiProperty } from '@nestjs/swagger';
import { CouleurZone as COULEURS_ZONE } from '../../../../generated/prisma/enums';
import type { CouleurZone } from '../../../../generated/prisma/enums';

// « Mes interventions » du technicien (US-01 « Consulter la liste de mes
// interventions 2.0 »). L'API classe les interventions en trois sections
// (écart du 09/12/2026) : l'écran n'a plus qu'à les afficher dans l'ordre.

export class ZoneInterventionTechnicienResponseDto {
    @ApiProperty()
    nom!: string;

    // L'écran affiche la zone dans sa couleur (RG7), gris si elle est
    // inactive : il applique couleurAffichee, l'API ne donne que le nom
    @ApiProperty({ enum: COULEURS_ZONE })
    couleur!: CouleurZone;

    @ApiProperty()
    isActive!: boolean;
}

export class ClientInterventionTechnicienResponseDto {
    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;
}

export class CycleInterventionTechnicienResponseDto {
    @ApiProperty({ example: 'VTT' })
    type!: string;

    @ApiProperty({ example: 'Decathlon' })
    marque!: string;
}

/**
 * Une card de la liste. La même forme dans les trois sections : la card de
 * *Non traitées* n'en affiche qu'une partie (RG6), et n'a jamais de repère.
 */
export class InterventionTechnicienListItemResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ example: '2026-06-02T06:30:00.000Z' })
    debut!: string;

    @ApiProperty({ example: 'Révision complète' })
    forfait!: string;

    // null si l'intervention n'a plus de créneau (ne devrait pas arriver
    // pour une Planifiée, mais l'écran ne doit pas planter)
    @ApiProperty({
        type: ZoneInterventionTechnicienResponseDto,
        nullable: true,
    })
    zone!: ZoneInterventionTechnicienResponseDto | null;

    @ApiProperty({ type: ClientInterventionTechnicienResponseDto })
    client!: ClientInterventionTechnicienResponseDto;

    @ApiProperty({ type: CycleInterventionTechnicienResponseDto })
    cycle!: CycleInterventionTechnicienResponseDto;

    // Un seul repère quand le client a laissé un commentaire, des photos ou
    // les deux (RG7) ; toujours faux dans Non traitées (CA14)
    @ApiProperty()
    repere!: boolean;
}

export class TechnicienInterventionsResponseDto {
    // Jours antérieurs à aujourd'hui, de la plus ancienne à la plus récente
    @ApiProperty({ type: [InterventionTechnicienListItemResponseDto] })
    nonTraitees!: InterventionTechnicienListItemResponseDto[];

    // Le jour même, par heure de début, même passée
    @ApiProperty({ type: [InterventionTechnicienListItemResponseDto] })
    aujourdhui!: InterventionTechnicienListItemResponseDto[];

    // Tous les jours suivants, par date et heure
    @ApiProperty({ type: [InterventionTechnicienListItemResponseDto] })
    aVenir!: InterventionTechnicienListItemResponseDto[];
}
