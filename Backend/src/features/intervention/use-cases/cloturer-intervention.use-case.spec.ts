import { BadRequestException, ConflictException } from '@nestjs/common';
import { CloturerInterventionUseCase } from './cloturer-intervention.use-case';
import type {
    EtatControle,
    IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { instantDuJour } from '../../../shared/domain/jour-travail';

// Logique du use case du bouton « Clôturer » (« (Admin) Contrôler le
// paiement et clôturer une intervention 2.0 ») : refus et date de clôture,
// avec un repository simulé. L'écriture (transaction, écriture
// conditionnelle, trace) est testée en intégration
// (test/cloturer-intervention.e2e-spec.ts).

// 23h30 UTC le 10/03 : il est déjà 0h30 le 11/03 à Paris. Le jour du fuseau
// d'exploitation n'est pas celui de l'UTC.
const MAINTENANT = new Date('2027-03-10T23:30:00.000Z');

// État lu en base, par défaut une Réalisée non clôturée, payée 59 € par
// carte le 01/03/2027, au prix figé de 59 € : pas d'écart
const etatLu = (e: Partial<EtatControle> = {}): EtatControle => ({
    statut: 'Realisee',
    cloturee: false,
    prixFige: 59,
    paiement: {
        montant: 59,
        mode: 'Carte bancaire',
        date: instantDuJour('2027-03-01', 0),
    },
    ...e,
});

describe('US-02 Clôturer une intervention 2.0', () => {
    let useCase: CloturerInterventionUseCase;
    let repo: {
        trouverEtatControle: jest.Mock;
        cloturer: jest.Mock;
    };

    // Payée 40 € pour un prix figé de 59 € : il y a un écart de montant
    const avecEcart = etatLu({
        paiement: {
            montant: 40,
            mode: 'Carte bancaire',
            date: instantDuJour('2027-03-01', 0),
        },
    });

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverEtatControle: jest.fn().mockResolvedValue(etatLu()),
            cloturer: jest.fn().mockResolvedValue({ ok: true }),
        };
        useCase = new CloturerInterventionUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    // L'erreur levée pour cette clôture (ou undefined si acceptée)
    const erreurDe = async (justification?: string) => {
        try {
            await useCase.execute('int-1', { justification });
            return undefined;
        } catch (err) {
            return err as Error;
        }
    };
    const codeDe = (err: unknown) =>
        err instanceof ConflictException || err instanceof BadRequestException
            ? (err.getResponse() as { code?: string }).code
            : undefined;

    it('CA03 — une clôture envoyée sur une intervention qui n’est pas Réalisée est refusée [RG3]', async () => {
        for (const statut of ['Planifiee', 'EnConflit', 'Annulee'] as const) {
            repo.trouverEtatControle.mockResolvedValue(etatLu({ statut }));

            const err = await erreurDe();

            expect(err).toBeInstanceOf(ConflictException);
            expect(codeDe(err)).toBe('CLOTURE_IMPOSSIBLE');
        }
        expect(repo.cloturer).not.toHaveBeenCalled();
    });

    it('CA07 — avec un écart de montant, une justification vide fait refuser la clôture par le serveur [RG8]', async () => {
        repo.trouverEtatControle.mockResolvedValue(avecEcart);

        // Absente, vide, ou faite d'espaces
        for (const justification of [undefined, '', '   ']) {
            const err = await erreurDe(justification);

            expect(err).toBeInstanceOf(BadRequestException);
            expect(codeDe(err)).toBe('JUSTIFICATION_OBLIGATOIRE');
        }
        expect(repo.cloturer).not.toHaveBeenCalled();
    });

    it('CA11 — la date de clôture est celle du jour dans le fuseau d’exploitation [RG7]', async () => {
        // 23h30 UTC le 10/03 : à Paris, on est déjà le 11/03
        await useCase.execute('int-1', {});

        expect(repo.cloturer).toHaveBeenCalledWith(
            expect.objectContaining({
                cloture: instantDuJour('2027-03-11', 0),
            }),
        );
    });
});
