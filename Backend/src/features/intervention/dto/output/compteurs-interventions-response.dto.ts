import { ApiProperty } from '@nestjs/swagger';

/**
 * Compteurs des onglets de la supervision (RG2) : Conflits, Planifiés et
 * À clôturer ; l'onglet Toutes n'en a pas. Le compteur des conflits est le
 * chiffre que l'alerte du tableau de bord reprendra (écart du 07/12/2026).
 */
export class CompteursInterventionsResponseDto {
    @ApiProperty()
    conflits!: number;

    @ApiProperty()
    planifies!: number;

    @ApiProperty()
    aCloturer!: number;
}
