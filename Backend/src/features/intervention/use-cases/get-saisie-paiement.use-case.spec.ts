import { NotFoundException } from '@nestjs/common';
import { GetSaisiePaiementUseCase } from './get-saisie-paiement.use-case';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';

// Valeurs préremplies de la saisie du paiement (écart E2 du 08/12/2026 :
// calculées par l'API, pas par la page), avec une horloge simulée.

// 10/03/2027 23h30 UTC = 11/03/2027 0h30 à Paris : « le jour » est le 11,
// pas le 10 qu'un calcul en UTC donnerait
const MAINTENANT = new Date('2027-03-10T23:30:00.000Z');

describe('US-02 Déclarer une intervention réalisée 2.0', () => {
    let useCase: GetSaisiePaiementUseCase;
    let repo: { trouverSaisiePaiement: jest.Mock };

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = { trouverSaisiePaiement: jest.fn() };
        useCase = new GetSaisiePaiementUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA02 — sans paiement, la saisie est préremplie avec le prix figé et le jour (fuseau d’exploitation) [RG5]', async () => {
        repo.trouverSaisiePaiement.mockResolvedValue({
            prixFige: 59,
            paiement: null,
        });

        const saisie = await useCase.execute('int-1');

        expect(saisie).toMatchObject({
            montant: 59,
            mode: null,
            dateEncaissement: '2027-03-11',
        });
        // Les modes proposés : l'énumération de Refonte 2.0
        expect(saisie.modesPaiement).toEqual([
            'Espèces',
            'Carte bancaire',
            'Chèque',
            'Virement',
        ]);
    });

    it('CA03 — avec un paiement existant (retour après un litige), la saisie est préremplie avec ce paiement [RG5]', async () => {
        repo.trouverSaisiePaiement.mockResolvedValue({
            prixFige: 59,
            // Encaissé le 01/03/2027 à minuit, heure de Paris
            paiement: {
                montant: 45,
                mode: 'Chèque',
                date: new Date('2027-02-28T23:00:00.000Z'),
            },
        });

        expect(await useCase.execute('int-1')).toMatchObject({
            montant: 45,
            mode: 'Chèque',
            dateEncaissement: '2027-03-01',
        });

        // Intervention inexistante : introuvable
        repo.trouverSaisiePaiement.mockResolvedValue(null);
        await expect(useCase.execute('int-x')).rejects.toBeInstanceOf(
            NotFoundException,
        );
    });
});
