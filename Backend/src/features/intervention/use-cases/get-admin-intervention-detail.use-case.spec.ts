import { GetAdminInterventionDetailUseCase } from './get-admin-intervention-detail.use-case';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';

// Logique du use case de la fiche : ce qu'il calcule à partir de ce que le
// repository a lu — le marqueur d'écart (RG5) et les actions permises par le
// statut (RG12). Ce que la fiche contient, la journée réduite et « plus de
// créneau » sont testés en intégration (test/fiche-intervention.e2e-spec.ts),
// comme CA17, qui doit aussi prouver que l'ajout d'un commentaire est accepté.

type Statut = 'Planifiee' | 'Realisee' | 'Annulee' | 'EnConflit';

// Fiche lue par le repository, réduite à ce qui compte ici
function ficheLue(
    options: {
        statut?: Statut;
        cloturee?: boolean;
        prixFige?: number;
        montantEncaisse?: number | null; // null = aucun paiement déclaré
    } = {},
) {
    const montant =
        options.montantEncaisse === undefined ? null : options.montantEncaisse;
    return {
        id: 'int-1',
        statut: options.statut ?? 'Planifiee',
        cloturee: options.cloturee ?? false,
        prixFige: options.prixFige ?? 59,
        paiement:
            montant === null
                ? null
                : {
                      montantEncaisse: montant,
                      dateEncaissement: '2027-03-01T10:00:00.000Z',
                      modePaiement: 'Espèces',
                  },
        planning: { journee: null },
    };
}

describe("US-02 Consulter la fiche d'une intervention 2.0", () => {
    let useCase: GetAdminInterventionDetailUseCase;
    let repo: { findFicheIntervention: jest.Mock };

    beforeEach(() => {
        repo = { findFicheIntervention: jest.fn() };
        useCase = new GetAdminInterventionDetailUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    // La fiche que renvoie le use case pour cette fiche lue
    const ficheDe = async (lue: ReturnType<typeof ficheLue>) => {
        repo.findFicheIntervention.mockResolvedValue(lue);
        return useCase.execute('int-1');
    };

    it("CA08 — un montant encaissé différent du prix figé porte le marqueur d'écart ; un montant égal, ou aucun paiement déclaré, n'en porte pas [RG5]", async () => {
        const realisee = { statut: 'Realisee' as const, prixFige: 59 };

        expect(
            (await ficheDe(ficheLue({ ...realisee, montantEncaisse: 55 })))
                .ecartMontant,
        ).toBe(true);
        // 59 et 59,00 : le même montant (Decimal de la base lu en nombre)
        expect(
            (await ficheDe(ficheLue({ ...realisee, montantEncaisse: 59.0 })))
                .ecartMontant,
        ).toBe(false);
        expect(
            (await ficheDe(ficheLue({ ...realisee, montantEncaisse: null })))
                .ecartMontant,
        ).toBe(false);
    });

    it('CA13 — une intervention planifiée propose modifier le statut [RG12]', async () => {
        const fiche = await ficheDe(ficheLue({ statut: 'Planifiee' }));

        expect(fiche.actions).toEqual(['modifier-statut']);
    });

    it('CA14 — une intervention en conflit propose modifier le statut et créer une nouvelle intervention pour ce client [RG12]', async () => {
        const fiche = await ficheDe(ficheLue({ statut: 'EnConflit' }));

        expect(fiche.actions).toEqual([
            'modifier-statut',
            'creer-intervention',
        ]);
    });

    it('CA15 — une intervention réalisée non clôturée propose clôturer et modifier le statut [RG12]', async () => {
        const fiche = await ficheDe(
            ficheLue({ statut: 'Realisee', cloturee: false }),
        );

        expect(fiche.actions).toEqual(['cloturer', 'modifier-statut']);
    });

    it('CA16 — une intervention réalisée clôturée ne propose que décocher la clôture [RG12]', async () => {
        const fiche = await ficheDe(
            ficheLue({ statut: 'Realisee', cloturee: true }),
        );

        expect(fiche.actions).toEqual(['decocher-cloture']);
    });
});
