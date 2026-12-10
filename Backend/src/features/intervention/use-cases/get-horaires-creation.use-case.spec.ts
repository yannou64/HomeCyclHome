import type { CreneauPlanifie } from '../../../shared/domain/blocs';
import {
    instantDuJour,
    type JourCalendaire,
} from '../../../shared/domain/jour-travail';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';
import { GetHorairesCreationUseCase } from './get-horaires-creation.use-case';

// Logique du calcul des horaires pour l'admin, repository simulé. Le bloc
// entier à venir et le déplacement commencé (CA02, CA04) sont testés sur la
// règle pure : shared/domain/blocs.spec.ts. Le contrôle de la demande (client,
// adresse, cycle, forfait, zone) est celui de l'US-01. CA05 et CA06 sont des
// critères *(manuel)*, vérifiés à l'écran.

const ZONE = 'zone-1';

// Le 01/06/2026 à Paris (heure d'été : UTC+2)
const AUJOURDHUI: JourCalendaire = '2026-06-01';
const a = (h: number, m = 0) => instantDuJour(AUJOURDHUI, h * 60 + m);

// Zone triangulaire autour du point de l'adresse (ray casting)
const POINTS_ZONE = [
    { latitude: 45.76, longitude: 4.83 },
    { latitude: 45.77, longitude: 4.85 },
    { latitude: 45.75, longitude: 4.86 },
];
const POINT_ADRESSE = { latitude: 45.7578, longitude: 4.8487 };

const DEMANDE = {
    clientId: 'client-1',
    adresseId: 'adresse-1',
    cycleId: 'cycle-1',
    forfaitId: 'forfait-1',
};

// Les créneaux libres d'un technicien, un jour, de `debut` à `fin` exclue
// (minutes d'horloge à Paris : 480 = 8h00)
function suite(
    jour: JourCalendaire,
    debut: number,
    fin: number,
    technicienId = 'tech-1',
): CreneauPlanifie[] {
    const creneaux: CreneauPlanifie[] = [];
    for (let m = debut; m < fin; m += 30) {
        creneaux.push({
            id: `${technicienId}-${jour}-${m}`,
            technicienId,
            zoneId: ZONE,
            dateDebut: instantDuJour(jour, m),
            statut: 'Libre',
        });
    }
    return creneaux;
}

// « 14:30 » : heure de Paris d'un instant ISO
const heure = (iso: string) =>
    new Date(iso).toLocaleTimeString('fr-FR', {
        timeZone: 'Europe/Paris',
        hour: '2-digit',
        minute: '2-digit',
    });

describe('US-02 Choisir un horaire pour le client 2.0', () => {
    let repo: Partial<Record<keyof IInterventionsRepository, jest.Mock>>;
    let useCase: GetHorairesCreationUseCase;

    beforeEach(() => {
        jest.useFakeTimers({ now: a(12) });
        repo = {
            trouverClientCreation: jest.fn().mockResolvedValue({
                id: 'client-1',
                prenom: 'Mathilde',
                nom: 'Dupont',
                email: 'm@exemple.test',
                telephone: '0612345678',
            }),
            trouverAdresseDuClient: jest.fn().mockResolvedValue(POINT_ADRESSE),
            cycleAppartientAuClient: jest.fn().mockResolvedValue(true),
            trouverForfait: jest.fn().mockResolvedValue({
                id: 'forfait-1',
                dureeMinutes: 60,
                isActif: true,
                prixActifId: 'prix-1',
            }),
            trouverZonesActives: jest
                .fn()
                .mockResolvedValue([{ id: ZONE, points: POINTS_ZONE }]),
            trouverCreneauxDeLaZone: jest.fn().mockResolvedValue([]),
            compterPlanifieesDuClient: jest.fn().mockResolvedValue(0),
            listerPlanifieesDuClient: jest.fn().mockResolvedValue([]),
        };
        useCase = new GetHorairesCreationUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("CA01 — cherche les horaires d'aujourd'hui au 30ᵉ jour, dans le fuseau d'exploitation [RG6]", async () => {
        const r = await useCase.execute(DEMANDE);

        // Aujourd'hui compris, le 30ᵉ jour compris en entier
        expect(r.periode).toEqual({ debut: '2026-06-01', fin: '2026-07-01' });
        expect(repo.trouverCreneauxDeLaZone).toHaveBeenCalledWith(
            ZONE,
            instantDuJour('2026-06-01', 0),
            instantDuJour('2026-07-02', 0),
        );

        // À 0h30 à Paris le 01/12, il est encore le 30/11 en UTC : la période
        // commence pourtant le 01/12, jour de Paris
        jest.setSystemTime(new Date('2026-11-30T23:30:00.000Z'));
        const nuit = await useCase.execute(DEMANDE);
        expect(nuit.periode).toEqual({
            debut: '2026-12-01',
            fin: '2026-12-31',
        });
    });

    it('CA03 — à 14h12, sur une suite libre de 8h00 à 18h00 et un forfait de 60 min, propose d’abord 15h00 [RG6]', async () => {
        jest.setSystemTime(a(14, 12));
        repo.trouverCreneauxDeLaZone!.mockResolvedValue(
            suite(AUJOURDHUI, 8 * 60, 18 * 60),
        );

        const r = await useCase.execute(DEMANDE);

        // Le déplacement aller se place à 14h30, l'intervention à 15h00
        expect(heure(r.horaires[0].debut)).toBe('15:00');
        expect(heure(r.horaires[0].fin)).toBe('16:00');
    });

    it('CA07 — ne renvoie pas le technicien avec les horaires [RG7]', async () => {
        repo.trouverCreneauxDeLaZone!.mockResolvedValue([
            ...suite(AUJOURDHUI, 13 * 60, 16 * 60, 'tech-1'),
            ...suite(AUJOURDHUI, 13 * 60, 16 * 60, 'tech-2'),
        ]);

        const r = await useCase.execute(DEMANDE);

        expect(r.horaires.length).toBeGreaterThan(0);
        // Début et fin seulement : ni technicien, ni déplacement, ni créneaux
        for (const h of r.horaires) {
            expect(Object.keys(h).sort()).toEqual(['debut', 'fin']);
        }
    });

    it('CA08 — propose normalement les horaires à un client qui a déjà 3 interventions planifiées [RG8]', async () => {
        repo.compterPlanifieesDuClient!.mockResolvedValue(3);
        repo.listerPlanifieesDuClient!.mockResolvedValue([
            { datePrevue: a(8), dureeMinutes: 60 },
            { datePrevue: a(9), dureeMinutes: 60 },
            { datePrevue: a(10), dureeMinutes: 60 },
        ]);
        repo.trouverCreneauxDeLaZone!.mockResolvedValue(
            suite(AUJOURDHUI, 13 * 60, 16 * 60),
        );

        const r = await useCase.execute(DEMANDE);

        // 13h00–16h00, 60 min : 13h30, 14h00 et 14h30
        expect(r.horaires.map((h) => heure(h.debut))).toEqual([
            '13:30',
            '14:00',
            '14:30',
        ]);
    });
});
