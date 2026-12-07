import { ApiProperty } from '@nestjs/swagger';

class ClientSnapshotDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;

    @ApiProperty()
    email!: string;

    @ApiProperty()
    telephone!: string;
}

class AdresseSnapshotDto {
    @ApiProperty({ nullable: true, type: String })
    numero!: string | null;

    @ApiProperty()
    rue!: string;

    @ApiProperty()
    codePostal!: string;

    @ApiProperty()
    ville!: string;
}

class CycleSnapshotDto {
    @ApiProperty()
    libelle!: string;

    @ApiProperty()
    marque!: string;

    @ApiProperty()
    type!: string;
}

class PhotoDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    urlS3!: string;
}

class ZoneDetailDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    nom!: string;
}

class TechnicienDetailDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;
}

// Fiche de la V1, provisoire : refondue par l'US-02 « Consulter la fiche
// d'une intervention 2.0 ».
export class AdminInterventionDetailResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ enum: ['Planifiee', 'Realisee', 'Annulee', 'EnConflit'] })
    statut!: 'Planifiee' | 'Realisee' | 'Annulee' | 'EnConflit';

    @ApiProperty()
    enRetard!: boolean;

    @ApiProperty()
    dateDebut!: string;

    @ApiProperty()
    forfaitNom!: string;

    @ApiProperty({ nullable: true, type: () => ZoneDetailDto })
    zone!: ZoneDetailDto | null;

    @ApiProperty({ nullable: true, type: () => TechnicienDetailDto })
    technicien!: TechnicienDetailDto | null;

    @ApiProperty()
    dateCreation!: string;

    @ApiProperty({ nullable: true, type: String })
    dateFin!: string | null;

    @ApiProperty()
    dureeMinutesSnapshot!: number;

    @ApiProperty({ nullable: true, type: String })
    commentaire!: string | null;

    @ApiProperty({ type: () => ClientSnapshotDto })
    client!: ClientSnapshotDto;

    @ApiProperty({ type: () => AdresseSnapshotDto })
    adresse!: AdresseSnapshotDto;

    @ApiProperty({ type: () => CycleSnapshotDto })
    cycle!: CycleSnapshotDto;

    @ApiProperty({ type: () => [PhotoDto] })
    photosClient!: PhotoDto[];

    @ApiProperty({ type: () => [PhotoDto] })
    photosTechnicien!: PhotoDto[];
}
