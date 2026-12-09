import type {
    IInterventionsRepository,
    InterventionTechnicien,
} from '../repositories/interventions.repository.interface';
import { GetTechnicienInterventionsUseCase } from './get-technicien-interventions.use-case';

// Le classement en sections dépend de l'instant présent et du fuseau : il est
// fait par l'API (écart du 09/12/2026) et testé ici avec une horloge simulée.
// L'accès, le filtrage et le contenu sont testés sur PostgreSQL :
// test/liste-interventions-technicien.e2e-spec.ts.

// Horloge figée : le mercredi 10/06/2026 à 12h00 à Paris (10h00 UTC, heure d'été)
const MAINTENANT = new Date('2026-06-10T10:00:00.000Z');

// Une intervention planifiée du technicien, ne différant que par son début
// et, au besoin, par ce que le client a joint
function intervention(
    id: string,
    debut: string,
    joint: { aCommentaire?: boolean; nbPhotos?: number } = {},
): InterventionTechnicien {
    return {
        id,
        debut: new Date(debut),
        forfait: 'Révision',
        zone: { nom: 'Croix-Rousse', couleur: 'Bleu', isActive: true },
        client: { prenom: 'Léa', nom: 'Martin' },
        cycle: { type: 'VTT', marque: 'Decathlon' },
        aCommentaire: joint.aCommentaire ?? false,
        nbPhotos: joint.nbPhotos ?? 0,
    };
}

// Construit le use case sur un repository simulé qui livre ces interventions
// (dans le désordre, pour prouver que le tri est fait par le use case)
function useCaseAvec(interventions: InterventionTechnicien[]) {
    const repo = {
        listerPlanifieesDuTechnicien: jest
            .fn()
            .mockResolvedValue(interventions),
    };
    return new GetTechnicienInterventionsUseCase(
        repo as unknown as IInterventionsRepository,
    );
}

const ids = (liste: { id: string }[]) => liste.map((i) => i.id);

describe('US-01 Consulter la liste de mes interventions 2.0', () => {
    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA07 — les interventions planifiées d’un jour antérieur sont dans Non traitées, de la plus ancienne à la plus récente [RG5]', async () => {
        const useCase = useCaseAvec([
            intervention('hier', '2026-06-09T15:00:00.000Z'),
            intervention('il-y-a-un-mois', '2026-05-10T07:00:00.000Z'),
            intervention('avant-hier', '2026-06-08T07:00:00.000Z'),
        ]);

        const sections = await useCase.execute('tech-1');

        expect(ids(sections.nonTraitees)).toEqual([
            'il-y-a-un-mois',
            'avant-hier',
            'hier',
        ]);
        expect(sections.aujourdhui).toEqual([]);
        expect(sections.aVenir).toEqual([]);
    });

    it('CA08 — les interventions du jour sont dans Aujourd’hui, par heure, même si leur heure est passée [RG5]', async () => {
        const useCase = useCaseAvec([
            // 16h00 à Paris : pas encore commencée
            intervention('cet-apres-midi', '2026-06-10T14:00:00.000Z'),
            // 8h00 à Paris : déjà passée, mais du jour
            intervention('ce-matin', '2026-06-10T06:00:00.000Z'),
            // 12h00 pile = maintenant
            intervention('midi', '2026-06-10T10:00:00.000Z'),
        ]);

        const sections = await useCase.execute('tech-1');

        expect(ids(sections.aujourdhui)).toEqual([
            'ce-matin',
            'midi',
            'cet-apres-midi',
        ]);
        expect(sections.nonTraitees).toEqual([]);
        expect(sections.aVenir).toEqual([]);
    });

    it('CA09 — les interventions des jours suivants sont toutes dans À venir, par date et heure [RG5]', async () => {
        const useCase = useCaseAvec([
            intervention('dans-un-mois', '2026-07-09T08:00:00.000Z'),
            intervention('demain-apres-midi', '2026-06-11T13:00:00.000Z'),
            intervention('demain-matin', '2026-06-11T06:30:00.000Z'),
            intervention('dans-une-semaine', '2026-06-17T08:00:00.000Z'),
        ]);

        const sections = await useCase.execute('tech-1');

        // Toutes, sans limite : la liste reste courte (réservations à 30 jours)
        expect(ids(sections.aVenir)).toEqual([
            'demain-matin',
            'demain-apres-midi',
            'dans-une-semaine',
            'dans-un-mois',
        ]);
        expect(sections.nonTraitees).toEqual([]);
        expect(sections.aujourdhui).toEqual([]);
    });

    it('CA10 — près de minuit, le jour d’une intervention est calculé dans le fuseau d’exploitation [RG5]', async () => {
        const useCase = useCaseAvec([
            // 23h30 UTC le 09/06 = 01h30 à Paris le 10/06 : aujourd'hui
            // (un calcul en UTC la classerait dans Non traitées)
            intervention('nuit-du-jour', '2026-06-09T23:30:00.000Z'),
            // 22h30 UTC le 10/06 = 00h30 à Paris le 11/06 : à venir
            // (un calcul en UTC la classerait dans Aujourd'hui)
            intervention('nuit-du-lendemain', '2026-06-10T22:30:00.000Z'),
            // 21h30 UTC le 09/06 = 23h30 à Paris le 09/06 : hier
            intervention('fin-de-soiree-hier', '2026-06-09T21:30:00.000Z'),
        ]);

        const sections = await useCase.execute('tech-1');

        expect(ids(sections.nonTraitees)).toEqual(['fin-de-soiree-hier']);
        expect(ids(sections.aujourdhui)).toEqual(['nuit-du-jour']);
        expect(ids(sections.aVenir)).toEqual(['nuit-du-lendemain']);
    });

    it('CA13 — une intervention avec un commentaire, des photos ou les deux porte un seul repère dans Aujourd’hui ou À venir [RG7]', async () => {
        const useCase = useCaseAvec([
            intervention('commentaire', '2026-06-10T08:00:00.000Z', {
                aCommentaire: true,
            }),
            intervention('photos', '2026-06-10T09:00:00.000Z', {
                nbPhotos: 3,
            }),
            intervention('les-deux', '2026-06-12T08:00:00.000Z', {
                aCommentaire: true,
                nbPhotos: 2,
            }),
        ]);

        const sections = await useCase.execute('tech-1');

        // Un seul repère, un booléen : pas un repère par élément joint
        const reperes = [...sections.aujourdhui, ...sections.aVenir].map(
            (i) => [i.id, i.repere],
        );
        expect(reperes).toEqual([
            ['commentaire', true],
            ['photos', true],
            ['les-deux', true],
        ]);
    });

    it('CA14 — une intervention sans commentaire ni photo, ou une card de Non traitées, ne porte aucun repère [RG7]', async () => {
        const useCase = useCaseAvec([
            intervention('rien-joint', '2026-06-11T08:00:00.000Z'),
            // Non traitée : aucun repère, même avec commentaire et photos
            intervention('non-traitee-jointe', '2026-06-09T08:00:00.000Z', {
                aCommentaire: true,
                nbPhotos: 1,
            }),
        ]);

        const sections = await useCase.execute('tech-1');

        expect(sections.aVenir.map((i) => i.repere)).toEqual([false]);
        expect(sections.nonTraitees.map((i) => i.repere)).toEqual([false]);
    });
});
