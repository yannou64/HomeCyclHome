import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { aujourdHui, jourTravail } from '../../../shared/domain/jour-travail';
import { MODES_PAIEMENT } from '../../../shared/domain/paiement';
import type { SaisiePaiementResponseDto } from '../dto/output/saisie-paiement-response.dto';

/**
 * Valeurs préremplies de la saisie du paiement, à l'ouverture de Réalisée
 * (US-02 « Déclarer une intervention réalisée 2.0 »). Calculées ici, pas par
 * la page (écart E2 du 08/12/2026) : choisir entre le paiement existant et le
 * prix figé est une règle (RG5), et « le jour » se calcule à Paris.
 */
@Injectable()
export class GetSaisiePaiementUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(id: string): Promise<SaisiePaiementResponseDto> {
        const lu = await this.repo.trouverSaisiePaiement(id);
        if (!lu) throw new NotFoundException('Intervention introuvable');

        const modesPaiement = [...MODES_PAIEMENT];
        // CA03 : retour après un litige, la saisie reprend le paiement
        // existant, que l'enregistrement remplacera
        if (lu.paiement) {
            return {
                montant: lu.paiement.montant,
                mode: lu.paiement.mode,
                dateEncaissement: jourTravail(lu.paiement.date),
                modesPaiement,
            };
        }
        // CA02 : le prix figé et le jour, dans le fuseau d'exploitation
        return {
            montant: lu.prixFige,
            mode: null,
            dateEncaissement: aujourdHui(new Date()),
            modesPaiement,
        };
    }
}
