import { BadRequestException, ConflictException } from '@nestjs/common';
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

describe("US-03 Annuler une intervention par l'admin 2.0", () => {
    let useCase: ModifierStatutInterventionUseCase;
    let repo: {
        trouverEtatTransition: jest.Mock;
        appliquerTransition: jest.Mock;
    };

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverEtatTransition: jest.fn(),
            appliquerTransition: jest.fn().mockResolvedValue({ ok: true }),
        };
        useCase = new ModifierStatutInterventionUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    // Annule l'intervention lue, avec ce motif
    const annuler = (lu: EtatTransition, motif?: string) => {
        repo.trouverEtatTransition.mockResolvedValue(lu);
        return useCase.execute('int-1', {
            statutAttendu: lu.statut,
            nouveauStatut: 'Annulee',
            motif,
        });
    };

    it("CA01 — sans motif, l'annulation est refusée par le serveur [RG7]", async () => {
        // Absent, vide ou fait seulement d'espaces (écart E3 du 08/12/2026)
        for (const motif of [undefined, '', '   ']) {
            const err = (await annuler(etatLu(), motif).catch(
                (e: unknown) => e,
            )) as BadRequestException;
            expect(err).toBeInstanceOf(BadRequestException);
            expect((err.getResponse() as { code: string }).code).toBe(
                'MOTIF_OBLIGATOIRE',
            );
        }
        expect(repo.appliquerTransition).not.toHaveBeenCalled();
    });

    it("CA04 — une Planifiée dont l'heure de début est passée est annulée par l'admin, contrairement au client [RG2]", async () => {
        // Commencée hier : le client ne pourrait plus l'annuler
        await expect(
            annuler(etatLu({ datePrevue: HIER }), 'Client absent'),
        ).resolves.toEqual({ statut: 'Annulee' });
        expect(repo.appliquerTransition).toHaveBeenCalledWith(
            expect.objectContaining({
                statutAttendu: 'Planifiee',
                nouveauStatut: 'Annulee',
                libererBloc: true,
            }),
        );
    });

    it('CA05 — une En conflit, avec ou sans créneaux, est annulée [RG2]', async () => {
        for (const aDesCreneaux of [true, false]) {
            await expect(
                annuler(
                    etatLu({ statut: 'EnConflit', aDesCreneaux }),
                    'Technicien malade',
                ),
            ).resolves.toEqual({ statut: 'Annulee' });
        }
        expect(repo.appliquerTransition).toHaveBeenCalledTimes(2);
    });
});

describe('US-02 Déclarer une intervention réalisée 2.0', () => {
    // 10/03/2027 23h30 UTC = 11/03/2027 0h30 à Paris : « aujourd'hui » est
    // le 11 dans le fuseau d'exploitation
    const MAINTENANT_PARIS = new Date('2027-03-10T23:30:00.000Z');

    let useCase: ModifierStatutInterventionUseCase;
    let repo: {
        trouverEtatTransition: jest.Mock;
        appliquerTransition: jest.Mock;
    };

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT_PARIS });
        repo = {
            trouverEtatTransition: jest.fn().mockResolvedValue(etatLu()),
            appliquerTransition: jest.fn().mockResolvedValue({ ok: true }),
        };
        useCase = new ModifierStatutInterventionUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    // Déclare l'intervention lue réalisée, avec cette date d'encaissement
    const declarer = (dateEncaissement?: string) =>
        useCase.execute('int-1', {
            statutAttendu: 'Planifiee',
            nouveauStatut: 'Realisee',
            paiement: { montant: 59, mode: 'Espèces', dateEncaissement },
        });
    const codeDe = (err: unknown) =>
        ((err as BadRequestException).getResponse() as { code?: string }).code;

    it("CA07 — une date d'encaissement absente ou future (fuseau d'exploitation) est refusée [RG5]", async () => {
        // Absente, puis demain à Paris (le 12)
        for (const date of [undefined, '2027-03-12']) {
            const err = await declarer(date).catch((e: unknown) => e);
            expect(err).toBeInstanceOf(BadRequestException);
            expect(codeDe(err)).toBe('DATE_ENCAISSEMENT');
        }
        expect(repo.appliquerTransition).not.toHaveBeenCalled();

        // Le 11 est aujourd'hui à Paris, même si l'UTC dit encore le 10 :
        // ce n'est pas une date future
        await expect(declarer('2027-03-11')).resolves.toEqual({
            statut: 'Realisee',
        });
    });

    it("CA08 — une date d'encaissement passée est acceptée [RG5]", async () => {
        await expect(declarer('2027-01-15')).resolves.toEqual({
            statut: 'Realisee',
        });
        expect(repo.appliquerTransition).toHaveBeenCalledWith(
            expect.objectContaining({
                nouveauStatut: 'Realisee',
                paiement: expect.objectContaining({
                    montant: 59,
                    mode: 'Espèces',
                }) as unknown,
            }),
        );
    });

    it("CA09 — une intervention dont l'heure de début n'est pas passée ne peut pas être déclarée réalisée [RG6]", async () => {
        // Commence le 11/03 à 9h30 à Paris : après maintenant (0h30)
        repo.trouverEtatTransition.mockResolvedValue(
            etatLu({ datePrevue: new Date('2027-03-11T08:30:00.000Z') }),
        );

        const err = await declarer('2027-03-11').catch((e: unknown) => e);

        expect(err).toBeInstanceOf(ConflictException);
        expect(codeDe(err)).toBe('DEBUT_NON_PASSE');
        expect(repo.appliquerTransition).not.toHaveBeenCalled();
    });
});
