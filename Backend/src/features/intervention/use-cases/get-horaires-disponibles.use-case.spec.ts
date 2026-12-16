import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { CreneauPlanifie } from '../../../shared/domain/blocs';
import {
    instantDuJour,
    type JourCalendaire,
} from '../../../shared/domain/jour-travail';
import type {
    ForfaitReservation,
    IInterventionsRepository,
    ZoneReservation,
} from '../repositories/interventions.repository.interface';
import { GetHorairesDisponiblesUseCase } from './get-horaires-disponibles.use-case';

// Logique du use case, repository simulé. Les critères du calcul des blocs
// (CA05 à CA13) sont dans shared/domain/blocs.spec.ts, ceux du choix d'un
// horaire par heure (CA14 à CA16) dans shared/domain/horaires.spec.ts, et la
// route publique (CA01) dans test/horaires-disponibles.e2e-spec.ts.

const ZONE = 'zone-1';
const FORFAIT = 'forfait-1';

// Horloge figée : le 01/06/2026 à 12h00 à Paris (10h00 UTC). Le lendemain est
// donc le 02/06/2026, et le 30ᵉ jour le 01/07/2026.
const MAINTENANT = new Date('2026-06-01T10:00:00.000Z');
const DEMAIN: JourCalendaire = '2026-06-02';
const APRES_DEMAIN: JourCalendaire = '2026-06-03';

const zoneActive: ZoneReservation = { id: ZONE, isActive: true };
const forfaitTarife: ForfaitReservation = {
    id: FORFAIT,
    dureeMinutes: 60,
    isActif: true,
    prixActifId: 'prix-1',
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

// « 2026-06-02 08:30 » : jour et heure de Paris d'un instant ISO
function enClair(iso: string): string {
    const d = new Date(iso);
    const jour = d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const heure = d.toLocaleTimeString('fr-FR', {
        timeZone: 'Europe/Paris',
        hour: '2-digit',
        minute: '2-digit',
    });
    return `${jour} ${heure}`;
}

describe('US-02 Calculer et proposer les horaires disponibles 2.0', () => {
    let repo: {
        trouverZone: jest.Mock;
        trouverForfait: jest.Mock;
        trouverCreneauxDeLaZone: jest.Mock;
    };
    let useCase: GetHorairesDisponiblesUseCase;

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverZone: jest.fn().mockResolvedValue(zoneActive),
            trouverForfait: jest.fn().mockResolvedValue(forfaitTarife),
            trouverCreneauxDeLaZone: jest.fn().mockResolvedValue([]),
        };
        useCase = new GetHorairesDisponiblesUseCase(
            repo as unknown as IInterventionsRepository,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    const demander = () =>
        useCase.execute({ zoneId: ZONE, forfaitId: FORFAIT });

    it('CA02 — une zone absente ou inactive fait refuser la demande [RG2]', async () => {
        repo.trouverZone.mockResolvedValueOnce(null);
        await expect(demander()).rejects.toThrow(NotFoundException);

        repo.trouverZone.mockResolvedValueOnce({ id: ZONE, isActive: false });
        await expect(demander()).rejects.toThrow(BadRequestException);

        // Aucun créneau n'est lu pour une demande refusée
        expect(repo.trouverCreneauxDeLaZone).not.toHaveBeenCalled();
    });

    it('CA03 — un forfait absent, inactif, sans prix actif ou de durée nulle fait refuser la demande [RG3]', async () => {
        repo.trouverForfait.mockResolvedValueOnce(null);
        await expect(demander()).rejects.toThrow(NotFoundException);

        for (const invalide of [
            { ...forfaitTarife, isActif: false },
            { ...forfaitTarife, prixActifId: null },
            { ...forfaitTarife, dureeMinutes: 0 },
        ]) {
            repo.trouverForfait.mockResolvedValueOnce(invalide);
            await expect(demander()).rejects.toThrow(BadRequestException);
        }

        // Le prix est cherché à la date de la demande (prix actif aujourd'hui)
        expect(repo.trouverForfait).toHaveBeenCalledWith(FORFAIT, MAINTENANT);
        expect(repo.trouverCreneauxDeLaZone).not.toHaveBeenCalled();
    });

    it('CA04 — les horaires sont cherchés du lendemain au 30ᵉ jour, dans le fuseau d’exploitation, sans période fournie par le client [RG4]', async () => {
        // 30/11/2026 à 23h30 UTC = 1er/12/2026 à 0h30 à Paris. En UTC on
        // serait encore le 30/11, et « demain » serait faux d'un jour.
        jest.setSystemTime(new Date('2026-11-30T23:30:00.000Z'));

        const reponse = await demander();

        expect(reponse.periode).toEqual({
            debut: '2026-12-02',
            fin: '2026-12-31',
        });
        // Créneaux lus du 02/12 0h00 à Paris (01/12 23h00 UTC) au 01/01 0h00
        // à Paris exclu (31/12 23h00 UTC) : le 31/12 est compris.
        expect(repo.trouverCreneauxDeLaZone).toHaveBeenCalledWith(
            ZONE,
            new Date('2026-12-01T23:00:00.000Z'),
            new Date('2026-12-31T23:00:00.000Z'),
        );
    });

    it('CA17 — chaque horaire porte un début et une fin arrondie, et la réponse ne contient aucune information sur le technicien [RG15, RG16]', async () => {
        // Forfait de 45 min : 2 créneaux, la fin affichée est début + 1h00
        repo.trouverForfait.mockResolvedValueOnce({
            ...forfaitTarife,
            dureeMinutes: 45,
        });
        repo.trouverCreneauxDeLaZone.mockResolvedValueOnce(
            suite(DEMAIN, 8 * 60, 10 * 60, 'tech-secret'),
        );

        const reponse = await demander();

        // Suite 8h00–10h00 : un seul bloc possible, 8h30–9h30
        expect(reponse.horaires).toEqual([
            {
                debut: instantDuJour(DEMAIN, 8 * 60 + 30).toISOString(),
                fin: instantDuJour(DEMAIN, 9 * 60 + 30).toISOString(),
            },
        ]);
        expect(JSON.stringify(reponse)).not.toContain('tech');
    });

    it('CA18 — les horaires renvoyés sont triés chronologiquement [RG15]', async () => {
        // Le repository livre le surlendemain avant le lendemain. Suites de
        // 2h30 (5 créneaux) : deux blocs de 60 min chacune.
        repo.trouverCreneauxDeLaZone.mockResolvedValueOnce([
            ...suite(APRES_DEMAIN, 8 * 60, 10 * 60 + 30),
            ...suite(DEMAIN, 14 * 60, 16 * 60 + 30),
        ]);

        const reponse = await demander();

        expect(reponse.horaires.map((h) => enClair(h.debut))).toEqual([
            '2026-06-02 14:30',
            '2026-06-02 15:00',
            '2026-06-03 08:30',
            '2026-06-03 09:00',
        ]);
    });

    it('CA19 — sans aucun horaire possible, la réponse est vide [RG18]', async () => {
        const reponse = await demander();

        expect(reponse.horaires).toEqual([]);
        // Sans horaire, pas de grille : le calendrier n'est pas affiché
        expect(reponse.grille).toBeNull();
        expect(reponse.periode).toEqual({
            debut: DEMAIN,
            fin: '2026-07-01',
        });
    });

    it('CA20 — une journée planifiée de 8h00 à 12h00 et un jour sans créneau : aucun horaire hors de 8h00–12h00, ni le jour sans créneau [RG6]', async () => {
        // Seul le lendemain est planifié, de 8h00 à 12h00 ; le surlendemain
        // n'a aucun créneau.
        repo.trouverCreneauxDeLaZone.mockResolvedValueOnce(
            suite(DEMAIN, 8 * 60, 12 * 60),
        );

        const reponse = await demander();

        expect(reponse.horaires.map((h) => enClair(h.debut))).toEqual([
            '2026-06-02 08:30',
            '2026-06-02 09:00',
            '2026-06-02 09:30',
            '2026-06-02 10:00',
            '2026-06-02 10:30',
        ]);
    });

    it('CA23 — premier début 8h30 et dernière fin 16h30 : grille de 8h00 à 17h00 ; une dernière fin à 17h00 donne une borne à 17h00 [RG15]', async () => {
        // Le premier début et la dernière fin tombent sur deux jours
        // différents : les bornes se calculent sur l'ensemble des jours, pas
        // jour par jour. Forfait de 60 min = déplacement + 2 créneaux +
        // déplacement : le lendemain (8h00–12h00) donne le premier début,
        // 8h30 ; le surlendemain (13h00–17h00) la dernière fin, 16h30
        // (horaire de 15h30, retour sur le créneau de 16h30).
        repo.trouverCreneauxDeLaZone.mockResolvedValueOnce([
            ...suite(DEMAIN, 8 * 60, 12 * 60),
            ...suite(APRES_DEMAIN, 13 * 60, 17 * 60),
        ]);
        const reponse = await demander();
        expect(reponse.grille).toEqual({ debut: '08:00', fin: '17:00' });

        // Le surlendemain va jusqu'à 17h30 : dernière fin à 17h00 (horaire
        // de 16h00), déjà une heure pleine, la borne reste 17h00
        repo.trouverCreneauxDeLaZone.mockResolvedValueOnce([
            ...suite(DEMAIN, 8 * 60, 12 * 60),
            ...suite(APRES_DEMAIN, 13 * 60, 17 * 60 + 30),
        ]);
        const fin17h = await demander();
        expect(fin17h.horaires.map((h) => enClair(h.fin)).at(-1)).toBe(
            '2026-06-03 17:00',
        );
        expect(fin17h.grille).toEqual({ debut: '08:00', fin: '17:00' });
    });
});
