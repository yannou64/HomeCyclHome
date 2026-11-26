import {
    blocsPossibles,
    type CreneauPlanifie,
    type StatutCreneau,
} from './blocs';
import { unHoraireParHeure } from './horaires';
import { instantDuJour } from './jour-travail';

// Critères de l'US-02 qui portent sur la règle pure « un seul horaire par
// heure de début, technicien le moins chargé » (RG13, RG14 de « (Client)
// Réserver une intervention 2.0 »). Elle sert aussi au recalcul du technicien
// à la confirmation (US-04).

const JOUR = '2026-06-01'; // un lundi
const ZONE = 'zone-est';

// Les créneaux de 30 min d'un technicien, de `debut` (inclus) à `fin` (exclue),
// heures entières ou demi-heures d'horloge à Paris. `statuts` remplace le
// statut de certains créneaux, repérés par leur heure (« 08:30 »).
function suite(
    technicienId: string,
    debut: string,
    fin: string,
    statuts: Record<string, StatutCreneau> = {},
): CreneauPlanifie[] {
    const enMinutes = (h: string) => {
        const [hh, mm] = h.split(':').map(Number);
        return hh * 60 + mm;
    };
    const creneaux: CreneauPlanifie[] = [];
    for (let m = enMinutes(debut); m < enMinutes(fin); m += 30) {
        const heure = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        creneaux.push({
            id: `${technicienId}-${heure}`,
            technicienId,
            zoneId: ZONE,
            dateDebut: instantDuJour(JOUR, m),
            statut: statuts[heure] ?? 'Libre',
        });
    }
    return creneaux;
}

// Calcule les blocs d'un forfait de 60 min, puis applique la règle testée
function horaires(creneaux: CreneauPlanifie[]) {
    return unHoraireParHeure(blocsPossibles(creneaux, ZONE, 60), creneaux);
}

const a8h30 = instantDuJour(JOUR, 8 * 60 + 30).getTime();

describe('US-02 Calculer et proposer les horaires disponibles 2.0', () => {
    it('CA14 — deux techniciens libres à la même heure : un seul horaire est proposé [RG13]', () => {
        // Deux suites identiques 8h00–12h00 : chaque heure de début possible
        // existe deux fois parmi les blocs, une fois par technicien.
        const creneaux = [
            ...suite('tech-a', '08:00', '12:00'),
            ...suite('tech-b', '08:00', '12:00'),
        ];
        expect(blocsPossibles(creneaux, ZONE, 60)).toHaveLength(10);

        const retenus = horaires(creneaux);

        // 8h30, 9h00, 9h30, 10h00, 10h30 : une seule fois chacune
        const debuts = retenus.map((b) => b.debut.getTime());
        expect(debuts).toHaveLength(5);
        expect(new Set(debuts).size).toBe(5);
    });

    it('CA15 — le technicien retenu est celui qui a le moins de créneaux d’intervention ce jour-là, les déplacements ne comptent pas [RG13, RG14]', () => {
        // tech-a : 1 créneau d'intervention réservé (16h30), encadré de deux
        // déplacements → charge 1.
        // tech-b : 4 déplacements, aucun créneau d'intervention → charge 0.
        // Si les déplacements comptaient, tech-b (4) serait plus chargé que
        // tech-a (3). tech-a est aussi le premier trouvé : seule la charge
        // peut faire retenir tech-b.
        const creneaux = [
            ...suite('tech-a', '08:00', '12:00'),
            ...suite('tech-a', '16:00', '17:30', {
                '16:00': 'Deplacement',
                '16:30': 'InterventionReservee',
                '17:00': 'Deplacement',
            }),
            ...suite('tech-b', '08:00', '12:00'),
            ...suite('tech-b', '14:00', '16:00', {
                '14:00': 'Deplacement',
                '14:30': 'Deplacement',
                '15:00': 'Deplacement',
                '15:30': 'Deplacement',
            }),
        ];

        const retenus = horaires(creneaux);

        const a830 = retenus.find((b) => b.debut.getTime() === a8h30);
        expect(a830?.technicienId).toBe('tech-b');
    });

    it('CA16 — à charge égale, le premier technicien trouvé est retenu, sans autre critère [RG13]', () => {
        // Même charge (0) : le premier trouvé est celui dont les créneaux
        // arrivent en premier (le repository les trie par heure puis par
        // technicien). On inverse l'ordre pour prouver que seul l'ordre compte.
        const creneauxBA = [
            ...suite('tech-b', '08:00', '12:00'),
            ...suite('tech-a', '08:00', '12:00'),
        ];
        const creneauxAB = [
            ...suite('tech-a', '08:00', '12:00'),
            ...suite('tech-b', '08:00', '12:00'),
        ];

        expect(
            horaires(creneauxBA).every((b) => b.technicienId === 'tech-b'),
        ).toBe(true);
        expect(
            horaires(creneauxAB).every((b) => b.technicienId === 'tech-a'),
        ).toBe(true);
    });
});
