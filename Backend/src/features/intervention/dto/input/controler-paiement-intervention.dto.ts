import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDefined, ValidateNested } from 'class-validator';
import { PaiementTransitionInputDto } from './modifier-statut-intervention.dto';

/**
 * Corps d'un « Enregistrer » du dialogue « Contrôler le paiement » de la
 * fiche (« (Admin) Contrôler le paiement et clôturer une intervention
 * 2.0 », US-01). La clôture est un geste distinct depuis l'écart E1 du
 * 15/12/2026 : CloturerInterventionDto.
 *
 * Le paiement reprend la forme et les validations de la déclaration par
 * l'admin (RG4 : « les mêmes validations ») : montant ≥ 0 au centime, mode de
 * l'énumération, date au format AAAA-MM-JJ. La présence de la date et son
 * caractère non futur se contrôlent dans le use case, qui connaît l'horloge.
 */
export class ControlerPaiementInterventionDto {
    // Toujours envoyé, même inchangé : le serveur compare lui-même (RG6)
    @ApiProperty({ type: () => PaiementTransitionInputDto })
    @IsDefined({ message: 'Le paiement est obligatoire.' })
    @ValidateNested()
    @Type(() => PaiementTransitionInputDto)
    paiement!: PaiementTransitionInputDto;
}
