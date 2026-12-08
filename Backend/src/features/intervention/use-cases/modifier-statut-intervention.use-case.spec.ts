import { ConflictException } from '@nestjs/common';
import { ModifierStatutInterventionUseCase } from './modifier-statut-intervention.use-case';
import type {
    EtatTransition,
    IInterventionsRepository,
} from '../repositories/interventions.repository.interface';

// Logique du use case qui applique une transition demandée par l'admin
// (« (Admin) Modifier le statut d'une intervention 2.0 ») : les refus, avec
// un repository simulé. L'écriture elle-même (transaction, écriture
// conditionnelle, trace) est testée en intégration.

const MAINTENANT = new Date('2027-03-10T12:00:00.000Z');
const HIER = new Date('2027-03-09T08:30:00.000Z');

// État lu en base, par défaut Planifiée, avec créneaux, commencée hier
const etatLu = (e: Partial<EtatTransition> = {}): EtatTransition => ({
    statut: 'Planifiee',
    aDesCreneaux: true,
    cloturee: false,
    datePrevue: HIER,
    ...e,
});

describe('US-01 Choisir une transition permise 2.0', () => {
    let useCase: ModifierStatutInterventionUseCase;
    let repo: { trouverEtatTransition: jest.Mock };

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = { trouverEtatTransition: jest.fn() };
        useCase = new ModifierStatutInterventionUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    // L'erreur levée pour cet état lu et cette demande (ou undefined)
    const refusDe = async (
        lu: EtatTransition,
        nouveauStatut: EtatTransition['statut'],
    ) => {
        repo.trouverEtatTransition.mockResolvedValue(lu);
        try {
            await useCase.execute('int-1', {
                statutAttendu: lu.statut,
                nouveauStatut,
                motif: 'Motif de test',
            });
            return undefined;
        } catch (err) {
            return err as ConflictException;
        }
    };
    const codeDe = (err: ConflictException | undefined) =>
        (err?.getResponse() as { code?: string } | undefined)?.code;

    it('CA10 — une transition absente du tableau, envoyée directement au serveur, est refusée [RG4]', async () => {
        // Réalisée vers Planifiée et vers Annulée : absentes du tableau ;
        // Planifiée vers Planifiée : le statut actuel n'est pas une transition
        const demandes: [EtatTransition, EtatTransition['statut']][] = [
            [etatLu({ statut: 'Realisee' }), 'Planifiee'],
            [etatLu({ statut: 'Realisee' }), 'Annulee'],
            [etatLu(), 'Planifiee'],
        ];
        for (const [lu, vers] of demandes) {
            const err = await refusDe(lu, vers);
            expect(err).toBeInstanceOf(ConflictException);
            expect(codeDe(err)).toBe('TRANSITION_INTERDITE');
        }
    });

    it('CA11 — toute transition depuis une intervention Annulée est refusée [RG3]', async () => {
        for (const vers of ['Planifiee', 'Realisee', 'EnConflit'] as const) {
            const err = await refusDe(
                etatLu({ statut: 'Annulee', aDesCreneaux: false }),
                vers,
            );
            expect(err).toBeInstanceOf(ConflictException);
            expect(codeDe(err)).toBe('ETAT_FINAL');
        }
    });

    it('CA12 — une En conflit sans créneau ne passe ni Planifiée ni Réalisée, avec un message invitant à créer une nouvelle intervention [RG3]', async () => {
        for (const vers of ['Planifiee', 'Realisee'] as const) {
            const err = await refusDe(
                etatLu({ statut: 'EnConflit', aDesCreneaux: false }),
                vers,
            );
            expect(err).toBeInstanceOf(ConflictException);
            expect(codeDe(err)).toBe('SANS_CRENEAU');
            expect(err?.message).toMatch(/nouvelle intervention/i);
        }
    });

    it('CA13 — une Réalisée clôturée refuse toute transition, avec un message invitant à décocher la clôture [RG3]', async () => {
        const err = await refusDe(
            etatLu({ statut: 'Realisee', cloturee: true }),
            'EnConflit',
        );
        expect(err).toBeInstanceOf(ConflictException);
        expect(codeDe(err)).toBe('CLOTUREE');
        expect(err?.message).toMatch(/décocher/i);
    });
});
