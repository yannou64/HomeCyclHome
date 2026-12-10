import { BadRequestException } from '@nestjs/common';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';
import { VerifierDemandeCreationUseCase } from './verifier-demande-creation.use-case';

// Logique du contrôle d'une demande de création, repository simulé. La
// propriété de l'adresse et du cycle, et les champs manquants, sont testés
// sur PostgreSQL : test/preparer-intervention-client.e2e-spec.ts.

// Zone triangulaire (ray casting) et deux points : l'un dedans, l'autre loin
const POINTS_ZONE = [
    { latitude: 45.76, longitude: 4.83 },
    { latitude: 45.77, longitude: 4.85 },
    { latitude: 45.75, longitude: 4.86 },
];
const POINT_HORS_ZONE = { latitude: 48.8566, longitude: 2.3522 };

const DEMANDE = {
    clientId: 'client-1',
    adresseId: 'adresse-1',
    cycleId: 'cycle-1',
    forfaitId: 'forfait-1',
};

describe('US-01 Préparer une intervention pour un client 2.0', () => {
    let repo: Partial<Record<keyof IInterventionsRepository, jest.Mock>>;
    let useCase: VerifierDemandeCreationUseCase;

    beforeEach(() => {
        // Demande valide en tout, sauf ce que chaque test change
        repo = {
            trouverClientCreation: jest.fn().mockResolvedValue({
                id: 'client-1',
                prenom: 'Mathilde',
                nom: 'Dupont',
                email: 'm@exemple.test',
                telephone: '0612345678',
            }),
            trouverAdresseDuClient: jest
                .fn()
                .mockResolvedValue(POINT_HORS_ZONE),
            cycleAppartientAuClient: jest.fn().mockResolvedValue(true),
            trouverForfait: jest.fn().mockResolvedValue({
                id: 'forfait-1',
                dureeMinutes: 60,
                isActif: true,
                prixActifId: 'prix-1',
            }),
            trouverZonesActives: jest
                .fn()
                .mockResolvedValue([{ id: 'zone-1', points: POINTS_ZONE }]),
        };
        useCase = new VerifierDemandeCreationUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    it('CA14 — refuse une adresse hors de toute zone active, avec un message clair [—]', async () => {
        const refus = useCase.execute(DEMANDE);

        await expect(refus).rejects.toBeInstanceOf(BadRequestException);
        await expect(refus).rejects.toThrow(
            'Cette adresse n’est pas dans une zone desservie.',
        );
    });
});
