import { ApiProperty } from '@nestjs/swagger';
import { StatutIntervention as STATUTS_INTERVENTION } from '../../../../generated/prisma/enums';
import type { StatutIntervention } from '../../../../generated/prisma/enums';

/** Résultat d'une transition appliquée : le nouveau statut. */
export class StatutModifieResponseDto {
    @ApiProperty({ enum: STATUTS_INTERVENTION })
    statut!: StatutIntervention;
}
