import { ApiProperty } from '@nestjs/swagger';

class ClientListeDto {
    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;

    @ApiProperty()
    telephone!: string;
}

class AdresseListeDto {
    @ApiProperty({ nullable: true, type: String })
    numero!: string | null;

    @ApiProperty()
    rue!: string;

    @ApiProperty()
    codePostal!: string;

    @ApiProperty()
    ville!: string;
}

class ZoneListeDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    nom!: string;
}

class TechnicienListeDto {
    @ApiProperty()
    id!: string;

    @ApiProperty()
    prenom!: string;

    @ApiProperty()
    nom!: string;
}

class PaiementListeDto {
    @ApiProperty({ description: 'Montant encaissé' })
    montantEncaisse!: number;

    @ApiProperty({ description: "Date d'encaissement" })
    dateEncaissement!: string;
}

/**
 * Une ligne d'un onglet de la supervision. Elle porte toutes les colonnes des
 * quatre onglets ; l'écran choisit celles de l'onglet affiché (RG4).
 */
export class AdminInterventionListItemResponseDto {
    @ApiProperty()
    id!: string;

    @ApiProperty({ enum: ['Planifiee', 'Realisee', 'Annulee', 'EnConflit'] })
    statut!: 'Planifiee' | 'Realisee' | 'Annulee' | 'EnConflit';

    // Il n'existe pas de statut « Clôturé » (RG6) : la clôture est portée par
    // la date de clôture. L'écran affiche « Réalisée · clôturée ».
    @ApiProperty({ description: 'Vrai si la date de clôture est renseignée' })
    cloturee!: boolean;

    @ApiProperty()
    dateDebut!: string;

    @ApiProperty({ type: () => ClientListeDto })
    client!: ClientListeDto;

    @ApiProperty({ type: () => AdresseListeDto })
    adresse!: AdresseListeDto;

    @ApiProperty()
    forfaitNom!: string;

    @ApiProperty({ type: () => TechnicienListeDto })
    technicien!: TechnicienListeDto;

    // Lue sur les créneaux de l'intervention : null quand elle n'en a plus
    // (En conflit sans créneau, Annulée), écart du 07/12/2026, option A.
    @ApiProperty({ nullable: true, type: () => ZoneListeDto })
    zone!: ZoneListeDto | null;

    // Null tant que le technicien n'a rien déclaré
    @ApiProperty({ nullable: true, type: () => PaiementListeDto })
    paiement!: PaiementListeDto | null;
}
