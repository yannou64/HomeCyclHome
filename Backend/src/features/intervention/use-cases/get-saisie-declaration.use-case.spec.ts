import { GetSaisieDeclarationUseCase } from './get-saisie-declaration.use-case';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';

// Données de la saisie du paiement par le technicien, avec un repository
// simulé. Les droits d'accès se testent de bout en bout (CA01 à CA04,
// test/saisir-paiement-technicien.e2e-spec.ts).

const TECHNICIEN = 'tech-1';
const MAINTENANT = new Date('2027-03-11T15:00:00.000Z');

describe("US-01 Saisir le paiement de l'intervention 2.0", () => {
    let useCase: GetSaisieDeclarationUseCase;
    let repo: { trouverEtatDeclaration: jest.Mock };

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = { trouverEtatDeclaration: jest.fn() };
        useCase = new GetSaisieDeclarationUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA07 — la liste des modes contient exactement les valeurs de l’énumération des modes de paiement [RG3]', async () => {
        // Sienne, Planifiée, commencée une heure plus tôt : déclarable
        repo.trouverEtatDeclaration.mockResolvedValue({
            technicienId: TECHNICIEN,
            statut: 'Planifiee',
            datePrevue: new Date('2027-03-11T14:00:00.000Z'),
            prixFige: 59,
        });

        const saisie = await useCase.execute('int-1', TECHNICIEN);

        // L'énumération de Refonte 2.0, dans son ordre, sans autre valeur
        expect(saisie.modesPaiement).toEqual([
            'Espèces',
            'Carte bancaire',
            'Chèque',
            'Virement',
        ]);
    });
});
