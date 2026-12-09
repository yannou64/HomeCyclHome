import { ApiProperty } from '@nestjs/swagger';

/**
 * Résultat d'un « Enregistrer » sur le bloc paiement (« (Admin) Contrôler
 * le paiement et clôturer une intervention 2.0 »). La page recharge ensuite
 * la fiche pour afficher le paiement et le marqueur d'écart à jour.
 */
export class ControlePaiementResponseDto {
    // false : rien n'avait changé, rien n'a été écrit (RG6, écart du 09/12/2026)
    @ApiProperty()
    paiementCorrige!: boolean;

    // true : la date de clôture vient d'être posée (RG7)
    @ApiProperty()
    cloturee!: boolean;
}
