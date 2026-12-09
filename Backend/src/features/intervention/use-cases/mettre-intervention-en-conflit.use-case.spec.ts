import { ConflictException } from '@nestjs/common';
import { MettreInterventionEnConflitUseCase } from './mettre-intervention-en-conflit.use-case';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';
import type { StatutIntervention } from '../../../generated/prisma/enums';

// Annulation ou signalement par le technicien, avec un repository simulé :
// la logique des contrôles du use case. Les droits d'accès de bout en bout
// et les validations du motif (ValidationPipe) se testent sur PostgreSQL
// (test/expliquer-annulation-probleme.e2e-spec.ts).

const TECHNICIEN = 'tech-1';
const MAINTENANT = new Date('2027-03-11T15:00:00.000Z');
const UNE_HEURE = 60 * 60 * 1000;
const UN_JOUR = 24 * UNE_HEURE;

describe("US-01 Expliquer l'annulation ou le problème 2.0", () => {
    let useCase: MettreInterventionEnConflitUseCase;
    let repo: {
        trouverEtatDeclaration: jest.Mock;
        appliquerTransition: jest.Mock;
    };

    // L'état lu de l'intervention : sienne et Planifiée, sauf ce que le
    // test fait varier
    const etat = (
        champs: { statut?: StatutIntervention; datePrevue?: Date } = {},
    ) => ({
        technicienId: TECHNICIEN,
        statut: 'Planifiee' as StatutIntervention,
        datePrevue: new Date(MAINTENANT.getTime() + UNE_HEURE),
        prixFige: 59,
        ...champs,
    });

    beforeEach(() => {
        // Horloge figée : « avant » et « après » le début sont exacts
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverEtatDeclaration: jest.fn(),
            // L'écriture (US-02) réussit : seul le contrôle est en jeu ici
            appliquerTransition: jest.fn().mockResolvedValue({ ok: true }),
        };
        useCase = new MettreInterventionEnConflitUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA02 — une intervention qui n’est pas Planifiée est refusée [RG1]', async () => {
        for (const statut of ['EnConflit', 'Realisee', 'Annulee'] as const) {
            repo.trouverEtatDeclaration.mockResolvedValue(etat({ statut }));

            for (const action of ['annulation', 'signalement'] as const) {
                const appel = useCase.execute('int-1', TECHNICIEN, {
                    action,
                    motif: 'Client absent.',
                });
                // 409 avec le code que l'écran lit déjà pour revenir à la
                // liste avec le message (fiche du technicien)
                await expect(appel).rejects.toBeInstanceOf(ConflictException);
                await expect(appel).rejects.toMatchObject({
                    response: { code: 'INTERVENTION_NON_PLANIFIEE' },
                });
            }
        }
        // Refusée à la lecture : rien n'est écrit
        expect(repo.appliquerTransition).not.toHaveBeenCalled();
    });

    it('CA03 — une intervention planifiée, avant comme après son heure de début, Non traitées comprises, accepte les deux actions [RG2]', async () => {
        const debuts = [
            // Avant le début : dans une heure
            new Date(MAINTENANT.getTime() + UNE_HEURE),
            // Après le début : commencée il y a une heure
            new Date(MAINTENANT.getTime() - UNE_HEURE),
            // Non traitée : passée il y a trois jours, jamais déclarée
            new Date(MAINTENANT.getTime() - 3 * UN_JOUR),
        ];

        for (const datePrevue of debuts) {
            repo.trouverEtatDeclaration.mockResolvedValue(etat({ datePrevue }));
            for (const action of ['annulation', 'signalement'] as const) {
                // Aucun refus lié à l'heure, contrairement à la déclaration
                await expect(
                    useCase.execute('int-1', TECHNICIEN, {
                        action,
                        motif: 'Client absent.',
                    }),
                ).resolves.toEqual({ statut: 'EnConflit' });
            }
        }
    });
});
