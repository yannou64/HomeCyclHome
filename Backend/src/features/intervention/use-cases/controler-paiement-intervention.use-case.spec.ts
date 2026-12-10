import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { ControlerPaiementInterventionUseCase } from './controler-paiement-intervention.use-case';
import type {
    ControleAEnregistrer,
    EtatControle,
    IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import type { ControlerPaiementInterventionDto } from '../dto/input/controler-paiement-intervention.dto';
import { instantDuJour } from '../../../shared/domain/jour-travail';

// Logique du use case qui enregistre le contrôle du paiement par l'admin
// (« (Admin) Contrôler le paiement et clôturer une intervention 2.0 ») :
// refus, validations et « aucun changement », avec un repository simulé.
// L'écriture (transaction, écriture conditionnelle, trace) est testée en
// intégration (test/controler-paiement.e2e-spec.ts).

// 23h30 UTC le 10/03 : il est déjà 0h30 le 11/03 à Paris. Le jour du fuseau
// d'exploitation n'est pas celui de l'UTC.
const MAINTENANT = new Date('2027-03-10T23:30:00.000Z');

// État lu en base, par défaut une Réalisée non clôturée, payée 59 € par
// carte le 01/03/2027, au prix figé de 59 €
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

// La correction envoyée, par défaut identique au paiement lu
const correction = (
    p: Partial<ControlerPaiementInterventionDto['paiement']> = {},
): ControlerPaiementInterventionDto => ({
    paiement: {
        montant: 59,
        mode: 'Carte bancaire',
        dateEncaissement: '2027-03-01',
        ...p,
    },
});

describe('US-01 Contrôler et corriger le paiement 2.0', () => {
    let useCase: ControlerPaiementInterventionUseCase;
    let repo: {
        trouverEtatControle: jest.Mock;
        enregistrerControle: jest.Mock;
    };

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverEtatControle: jest.fn().mockResolvedValue(etatLu()),
            enregistrerControle: jest.fn().mockResolvedValue({ ok: true }),
        };
        useCase = new ControlerPaiementInterventionUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    // L'erreur levée pour cette correction (ou undefined si acceptée)
    const erreurDe = async (dto: ControlerPaiementInterventionDto) => {
        try {
            await useCase.execute('int-1', dto);
            return undefined;
        } catch (err) {
            return err as Error;
        }
    };
    const codeDe = (err: unknown) =>
        err instanceof ConflictException || err instanceof BadRequestException
            ? (err.getResponse() as { code?: string }).code
            : undefined;

    it('CA02 — une correction sur une intervention inexistante répond « introuvable » [—]', async () => {
        repo.trouverEtatControle.mockResolvedValue(null);

        const err = await erreurDe(correction({ montant: 45 }));

        expect(err).toBeInstanceOf(NotFoundException);
        expect(repo.enregistrerControle).not.toHaveBeenCalled();
    });

    it('CA04 — une correction sur une intervention clôturée est refusée, avec un message invitant à décocher la clôture [RG5]', async () => {
        repo.trouverEtatControle.mockResolvedValue(etatLu({ cloturee: true }));

        const err = await erreurDe(correction({ montant: 45 }));

        expect(err).toBeInstanceOf(ConflictException);
        expect(codeDe(err)).toBe('CLOTUREE');
        expect(err?.message).toMatch(/décoch/i);
        expect(repo.enregistrerControle).not.toHaveBeenCalled();
    });

    it('CA05 — une correction sur une intervention En conflit est refusée [RG5]', async () => {
        repo.trouverEtatControle.mockResolvedValue(
            etatLu({ statut: 'EnConflit' }),
        );

        const err = await erreurDe(correction({ montant: 45 }));

        expect(err).toBeInstanceOf(ConflictException);
        expect(codeDe(err)).toBe('PAIEMENT_NON_MODIFIABLE');
        expect(repo.enregistrerControle).not.toHaveBeenCalled();
    });

    it('CA19 — une correction sur une intervention Planifiée ou Annulée est refusée [RG5]', async () => {
        // Planifiée : pas encore de paiement. Annulée : peut en garder un
        // (En conflit → Annulée est permis). Les deux sont refusées pareil.
        const etats = [
            etatLu({ statut: 'Planifiee', paiement: null }),
            etatLu({ statut: 'Annulee' }),
        ];
        for (const etat of etats) {
            repo.trouverEtatControle.mockResolvedValue(etat);

            const err = await erreurDe(correction({ montant: 45 }));

            expect(err).toBeInstanceOf(ConflictException);
            expect(codeDe(err)).toBe('PAIEMENT_NON_MODIFIABLE');
        }
        expect(repo.enregistrerControle).not.toHaveBeenCalled();
    });

    it('CA09 — une date d’encaissement absente ou future, au jour de Paris, est refusée [RG4]', async () => {
        // Absente, puis le 12/03 : demain à Paris (il y est 0h30 le 11/03)
        for (const dateEncaissement of [undefined, '2027-03-12']) {
            const err = await erreurDe(correction({ dateEncaissement }));

            expect(err).toBeInstanceOf(BadRequestException);
            expect(codeDe(err)).toBe('DATE_ENCAISSEMENT');
        }
        expect(repo.enregistrerControle).not.toHaveBeenCalled();
    });

    it('CA10 — un montant à zéro et une date passée sont acceptés [RG4]', async () => {
        // Le 11/03 est aujourd'hui à Paris, même si l'UTC dit encore le 10
        for (const dateEncaissement of ['2027-02-15', '2027-03-11']) {
            repo.enregistrerControle.mockClear();

            const err = await erreurDe(
                correction({ montant: 0, dateEncaissement }),
            );

            expect(err).toBeUndefined();
            expect(repo.enregistrerControle).toHaveBeenCalledWith(
                expect.objectContaining({
                    paiement: {
                        montant: 0,
                        mode: 'Carte bancaire',
                        date: instantDuJour(dateEncaissement, 0),
                    },
                }),
            );
        }
    });

    it('CA16 — un enregistrement sans aucun changement n’écrit rien, pas même une trace [RG6]', async () => {
        // 59 et 59.00 sont le même montant ; même mode, même jour
        const reponse = await useCase.execute('int-1', correction());

        expect(repo.enregistrerControle).not.toHaveBeenCalled();
        expect(reponse).toEqual({ paiementCorrige: false, cloturee: false });
    });
});

describe('US-02 Clôturer une intervention 2.0', () => {
    let useCase: ControlerPaiementInterventionUseCase;
    let repo: {
        trouverEtatControle: jest.Mock;
        enregistrerControle: jest.Mock;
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
            enregistrerControle: jest.fn().mockResolvedValue({ ok: true }),
        };
        useCase = new ControlerPaiementInterventionUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    // Une clôture, sans correction par défaut (paiement de 59 € inchangé)
    const cloture = (
        p: Partial<ControlerPaiementInterventionDto['paiement']> = {},
        justification?: string,
    ): ControlerPaiementInterventionDto => ({
        ...correction(p),
        cloturer: true,
        justification,
    });

    const erreurDe = async (dto: ControlerPaiementInterventionDto) => {
        try {
            await useCase.execute('int-1', dto);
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

            const err = await erreurDe(cloture());

            expect(err).toBeInstanceOf(ConflictException);
            expect(codeDe(err)).toBe('CLOTURE_IMPOSSIBLE');
        }
        expect(repo.enregistrerControle).not.toHaveBeenCalled();
    });

    it('CA07 — avec un écart de montant, une justification vide fait refuser la clôture par le serveur [RG8]', async () => {
        repo.trouverEtatControle.mockResolvedValue(avecEcart);

        // Absente, vide, ou faite d'espaces
        for (const justification of [undefined, '', '   ']) {
            const err = await erreurDe(cloture({ montant: 40 }, justification));

            expect(err).toBeInstanceOf(BadRequestException);
            expect(codeDe(err)).toBe('JUSTIFICATION_OBLIGATOIRE');
        }
        expect(repo.enregistrerControle).not.toHaveBeenCalled();
    });

    it('CA09 — un montant corrigé vers le prix figé et clôturé du même geste : l’écart se calcule sur le montant corrigé, aucune justification n’est exigée [RG8]', async () => {
        repo.trouverEtatControle.mockResolvedValue(avecEcart);

        // Payé 40 €, corrigé à 59 € = le prix figé, sans justification
        const err = await erreurDe(cloture({ montant: 59 }));

        expect(err).toBeUndefined();
        // Correction et clôture partent ensemble, dans la même écriture
        expect(repo.enregistrerControle).toHaveBeenCalledTimes(1);
        const [ecrit] = repo.enregistrerControle.mock.calls[0] as [
            ControleAEnregistrer,
        ];
        expect(ecrit.paiement?.montant).toBe(59);
        expect(ecrit.cloture).toBeInstanceOf(Date);
    });

    it('CA11 — la date de clôture est celle du jour dans le fuseau d’exploitation [RG7]', async () => {
        // 23h30 UTC le 10/03 : à Paris, on est déjà le 11/03
        const reponse = await useCase.execute('int-1', cloture());

        expect(repo.enregistrerControle).toHaveBeenCalledWith(
            expect.objectContaining({
                cloture: instantDuJour('2027-03-11', 0),
                // Paiement inchangé : il n'est pas réécrit
                paiement: null,
            }),
        );
        expect(reponse).toEqual({ paiementCorrige: false, cloturee: true });
    });
});
