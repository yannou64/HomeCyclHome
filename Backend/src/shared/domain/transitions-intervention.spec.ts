import {
    statutsPermis,
    type EtatIntervention,
} from './transitions-intervention';

// Tableau des transitions de l'admin (RG2, RG3, RG4, RG6 de « (Admin)
// Modifier le statut d'une intervention 2.0 ») : règle pure, sans base ni
// horloge système — l'instant présent est passé en paramètre.

const MAINTENANT = new Date('2027-03-10T12:00:00.000Z');
const HIER = new Date('2027-03-09T08:30:00.000Z'); // début passé
const DEMAIN = new Date('2027-03-11T08:30:00.000Z'); // début à venir

// Un état d'intervention, par défaut Planifiée, avec créneaux, non clôturée,
// commencée la veille
const etat = (e: Partial<EtatIntervention> = {}): EtatIntervention => ({
    statut: 'Planifiee',
    aDesCreneaux: true,
    cloturee: false,
    datePrevue: HIER,
    ...e,
});

// Comparaison sans dépendre de l'ordre de la liste
const trie = (s: string[]) => [...s].sort();

describe('US-01 Choisir une transition permise 2.0', () => {
    it('CA03 — une intervention Planifiée propose Annulée, Réalisée et En conflit [RG2]', () => {
        expect(trie(statutsPermis(etat(), MAINTENANT))).toEqual(
            trie(['Annulee', 'Realisee', 'EnConflit']),
        );
    });

    it('CA04 — une intervention En conflit sans créneau propose uniquement Annulée [RG2]', () => {
        expect(
            statutsPermis(
                etat({ statut: 'EnConflit', aDesCreneaux: false }),
                MAINTENANT,
            ),
        ).toEqual(['Annulee']);
    });

    it('CA05 — une intervention En conflit avec créneaux propose Annulée, Réalisée et Planifiée [RG2]', () => {
        expect(
            trie(statutsPermis(etat({ statut: 'EnConflit' }), MAINTENANT)),
        ).toEqual(trie(['Annulee', 'Realisee', 'Planifiee']));
    });

    it('CA06 — une intervention Réalisée non clôturée propose uniquement En conflit [RG2]', () => {
        expect(statutsPermis(etat({ statut: 'Realisee' }), MAINTENANT)).toEqual(
            ['EnConflit'],
        );
    });

    it("CA07 — Réalisée n'est pas proposée tant que l'heure de début n'est pas passée ; à l'instant même du début, elle l'est [RG6]", () => {
        // Planifiée et En conflit avec créneaux, début demain : pas Réalisée
        for (const statut of ['Planifiee', 'EnConflit'] as const) {
            expect(
                statutsPermis(etat({ statut, datePrevue: DEMAIN }), MAINTENANT),
            ).not.toContain('Realisee');
        }
        // Début = maintenant : passé (écart du 08/12/2026, début ≤ maintenant)
        expect(
            statutsPermis(etat({ datePrevue: MAINTENANT }), MAINTENANT),
        ).toContain('Realisee');
    });

    it('CA08 — le statut actuel ne figure jamais parmi les statuts proposés [RG4]', () => {
        const etats: EtatIntervention[] = [
            etat(),
            etat({ statut: 'EnConflit' }),
            etat({ statut: 'EnConflit', aDesCreneaux: false }),
            etat({ statut: 'Realisee' }),
            etat({ statut: 'Realisee', cloturee: true }),
            etat({ statut: 'Annulee', aDesCreneaux: false }),
        ];
        for (const e of etats) {
            expect(statutsPermis(e, MAINTENANT)).not.toContain(e.statut);
        }
    });
});
