import { ConflictException } from '@nestjs/common';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';
import { AnnulerInterventionUseCase } from './annuler-intervention.use-case';

// Règles d'annulation (RG5), repository simulé, horloge figée. Ce qui dépend
// de la base (droits d'accès, transaction, libération du bloc, écriture
// conditionnelle) est testé sur PostgreSQL : test/annuler-intervention.e2e-spec.ts.

const CLIENT = 'client-1';
// Horloge figée : le 10/06/2026 à 12h00 à Paris (10h00 UTC)
const MAINTENANT = new Date('2026-06-10T10:00:00.000Z');
const DEMAIN = new Date('2026-06-11T06:30:00.000Z');
const HIER = new Date('2026-06-09T06:30:00.000Z');

describe('US-03 Annuler une intervention 2.0', () => {
    let repo: {
        trouverInterventionAAnnuler: jest.Mock;
        annulerIntervention: jest.Mock;
    };
    let useCase: AnnulerInterventionUseCase;

    // Intervention du client, au statut et à la date donnés
    const lue = (statut: string, datePrevue: Date) =>
        repo.trouverInterventionAAnnuler.mockResolvedValueOnce({
            clientId: CLIENT,
            statut,
            datePrevue,
        });

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverInterventionAAnnuler: jest.fn(),
            annulerIntervention: jest.fn().mockResolvedValue({ ok: true }),
        };
        useCase = new AnnulerInterventionUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA03 — une intervention Planifiée à venir ou En conflit est annulée, sans délai de prévenance [RG5]', async () => {
        // Planifiée demain : aucun délai de prévenance n'est exigé
        lue('Planifiee', DEMAIN);
        await expect(useCase.execute('int-1', CLIENT)).resolves.toEqual({
            id: 'int-1',
            statut: 'Annulee',
        });
        // En conflit, même si son heure est passée (RG5 ne vise que Planifiée)
        lue('EnConflit', HIER);
        await expect(useCase.execute('int-2', CLIENT)).resolves.toEqual({
            id: 'int-2',
            statut: 'Annulee',
        });

        // L'écriture est conditionnée au statut lu (écriture conditionnelle)
        expect(repo.annulerIntervention).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                interventionId: 'int-1',
                statutAttendu: 'Planifiee',
            }),
        );
        expect(repo.annulerIntervention).toHaveBeenNthCalledWith(
            2,
            expect.objectContaining({
                interventionId: 'int-2',
                statutAttendu: 'EnConflit',
            }),
        );
    });

    it('CA04 — une intervention Planifiée dont l’heure de début est passée n’est pas annulée, avec un message invitant à contacter l’entreprise [RG5]', async () => {
        lue('Planifiee', HIER);

        const refus = useCase.execute('int-1', CLIENT);

        await expect(refus).rejects.toThrow(ConflictException);
        await expect(refus).rejects.toMatchObject({
            response: {
                code: 'HEURE_PASSEE',
                message: expect.stringContaining('contacter') as unknown,
            },
        });
        expect(repo.annulerIntervention).not.toHaveBeenCalled();
    });

    it('CA06 — une intervention qui ne peut pas être annulée (Réalisée, Annulée) est refusée, même par une requête directe [RG5]', async () => {
        for (const statut of ['Realisee', 'Annulee']) {
            lue(statut, DEMAIN);
            await expect(
                useCase.execute('int-1', CLIENT),
            ).rejects.toMatchObject({
                response: { code: 'NON_ANNULABLE' },
            });
        }
        expect(repo.annulerIntervention).not.toHaveBeenCalled();
    });
});
