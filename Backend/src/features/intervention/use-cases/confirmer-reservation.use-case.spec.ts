import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import type {
    CreneauPlanifie,
    StatutCreneau,
} from '../../../shared/domain/blocs';
import {
    instantDuJour,
    type JourCalendaire,
} from '../../../shared/domain/jour-travail';
import type { CreateInterventionDto } from '../dto/input/create-intervention.dto';
import type {
    ForfaitReservation,
    IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { ConfirmerReservationUseCase } from './confirmer-reservation.use-case';

// Logique du use case, repository et e-mail simulés. Ce qui dépend de la base
// (transaction, écriture conditionnelle, concurrence, propriété du cycle et de
// l'adresse, données écrites) est testé sur PostgreSQL :
// test/confirmer-reservation.e2e-spec.ts.

const CLIENT = 'client-1';
const ZONE = 'zone-1';

// Horloge figée : le 01/06/2026 à 12h00 à Paris ; le lendemain est le 02/06
const MAINTENANT = new Date('2026-06-01T10:00:00.000Z');
const DEMAIN: JourCalendaire = '2026-06-02';

// Zone triangulaire autour du point de l'adresse enregistrée (ray casting)
const POINTS_ZONE = [
    { latitude: 45.76, longitude: 4.83 },
    { latitude: 45.77, longitude: 4.85 },
    { latitude: 45.75, longitude: 4.86 },
];
const POINT_ADRESSE = { latitude: 45.7578, longitude: 4.8487 };

const forfaitTarife: ForfaitReservation = {
    id: 'forfait-1',
    dureeMinutes: 60,
    isActif: true,
    prixActifId: 'prix-1',
};

// Heure d'horloge à Paris, le lendemain : « 8h30 » → instant
const a = (h: number, m = 0) => instantDuJour(DEMAIN, h * 60 + m);

// Créneaux d'un technicien le lendemain, de `debut` à `fin` exclue (heures
// décimales : 8.5 = 8h30). `statuts` remplace le statut de certaines heures.
function suite(
    technicienId: string,
    debut: number,
    fin: number,
    statuts: Record<number, StatutCreneau> = {},
): CreneauPlanifie[] {
    const creneaux: CreneauPlanifie[] = [];
    for (let h = debut; h < fin; h += 0.5) {
        creneaux.push({
            id: `${technicienId}-${h}`,
            technicienId,
            zoneId: ZONE,
            dateDebut: instantDuJour(DEMAIN, h * 60),
            statut: statuts[h] ?? 'Libre',
        });
    }
    return creneaux;
}

// Une intervention Planifiée du client, le lendemain
const planifiee = (h: number, m: number, dureeMinutes = 60) => ({
    datePrevue: a(h, m),
    dureeMinutes,
});

describe('US-04 Confirmer la réservation 2.0', () => {
    let repo: Record<keyof IInterventionsRepository, jest.Mock>;
    let email: { sendInterventionConfirmationEmail: jest.Mock };
    let useCase: ConfirmerReservationUseCase;

    // Réservation valide par défaut : adresse et cycle enregistrés, 8h30
    // Type de retour explicite : « source » garde son type littéral
    const dto = (
        surcharge: Partial<CreateInterventionDto> = {},
    ): CreateInterventionDto => ({
        adresse: { source: 'saved', adresseId: 'adresse-1' },
        cycle: { source: 'existing', cycleId: 'cycle-1' },
        forfaitId: 'forfait-1',
        debut: a(8, 30).toISOString(),
        ...surcharge,
    });

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverForfait: jest.fn().mockResolvedValue(forfaitTarife),
            cycleAppartientAuClient: jest.fn().mockResolvedValue(true),
            trouverMarqueEtType: jest.fn().mockResolvedValue(null),
            trouverAdresseDuClient: jest.fn().mockResolvedValue(POINT_ADRESSE),
            trouverZonesActives: jest
                .fn()
                .mockResolvedValue([{ id: ZONE, points: POINTS_ZONE }]),
            listerPlanifieesDuClient: jest.fn().mockResolvedValue([]),
            trouverCreneauxDeLaZone: jest
                .fn()
                .mockResolvedValue(suite('tech-1', 8, 12)),
            trouverClient: jest
                .fn()
                .mockResolvedValue({ email: 'c@test.fr', prenom: 'Camille' }),
            reserverBloc: jest
                .fn()
                .mockResolvedValue({ ok: true, interventionId: 'int-1' }),
            ajouterCommentaireSysteme: jest.fn().mockResolvedValue(undefined),
        } as unknown as Record<keyof IInterventionsRepository, jest.Mock>;
        email = {
            sendInterventionConfirmationEmail: jest
                .fn()
                .mockResolvedValue(undefined),
        };
        useCase = new ConfirmerReservationUseCase(repo, email);
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA06 — un client avec 3 interventions planifiées voit sa réservation refusée avec le code de la limite atteinte [RG19]', async () => {
        repo.listerPlanifieesDuClient.mockResolvedValueOnce([
            planifiee(14, 0),
            planifiee(15, 30),
            planifiee(17, 0),
        ]);

        const refus = useCase.execute(CLIENT, dto());

        await expect(refus).rejects.toThrow(ConflictException);
        // Le code permet au tunnel d'afficher le lien vers ses interventions
        await expect(refus).rejects.toMatchObject({
            response: { code: 'LIMITE_ATTEINTE' },
        });
        expect(repo.reserverBloc).not.toHaveBeenCalled();
    });

    it('CA07 — un horaire qui chevauche une intervention planifiée du client est refusé, quels que soient le technicien et la zone [RG20]', async () => {
        // L'intervention existante (9h00–10h00) ne dit rien de son technicien
        // ni de sa zone : seule sa plage compte. 8h30–9h30 la chevauche.
        repo.listerPlanifieesDuClient.mockResolvedValueOnce([planifiee(9, 0)]);

        const refus = useCase.execute(CLIENT, dto());

        await expect(refus).rejects.toThrow(ConflictException);
        await expect(refus).rejects.toMatchObject({
            response: { code: 'CHEVAUCHEMENT' },
        });
        expect(repo.reserverBloc).not.toHaveBeenCalled();
    });

    it('CA08 — deux interventions qui se touchent sans se chevaucher : la réservation est acceptée [RG20]', async () => {
        // 7h30–8h30 finit quand la nouvelle commence ; 9h30–10h30 commence
        // quand elle finit (8h30–9h30). Plages comparées sans les déplacements.
        repo.listerPlanifieesDuClient.mockResolvedValueOnce([
            planifiee(7, 30),
            planifiee(9, 30),
        ]);

        await expect(useCase.execute(CLIENT, dto())).resolves.toMatchObject({
            id: 'int-1',
        });
        expect(repo.reserverBloc).toHaveBeenCalled();
    });

    it('CA09 — un bloc pris entre-temps fait refuser la réservation avec « Cet horaire n’est plus disponible » [RG22, RG23]', async () => {
        // Le calcul trouve encore le bloc, mais l'écriture conditionnelle
        // échoue : un autre client l'a réservé entre la lecture et l'écriture
        repo.reserverBloc.mockResolvedValueOnce({ ok: false });

        const refus = useCase.execute(CLIENT, dto());

        await expect(refus).rejects.toThrow(ConflictException);
        await expect(refus).rejects.toMatchObject({
            response: {
                message: "Cet horaire n'est plus disponible",
                code: 'HORAIRE_INDISPONIBLE',
            },
        });
    });

    it('CA10 — un horaire jamais proposé par le calcul, transmis par une requête directe, est refusé [RG22]', async () => {
        // 8h45 n'est le début d'aucun bloc ; 8h00 est le départ du magasin
        // (RG11) ; aujourd'hui est hors de la période (RG4)
        for (const debut of [
            a(8, 45),
            a(8, 0),
            instantDuJour('2026-06-01', 15 * 60),
        ]) {
            await expect(
                useCase.execute(CLIENT, dto({ debut: debut.toISOString() })),
            ).rejects.toMatchObject({
                response: { code: 'HORAIRE_INDISPONIBLE' },
            });
        }
        expect(repo.reserverBloc).not.toHaveBeenCalled();
    });

    it('CA11 — un forfait devenu inactif ou sans prix entre-temps fait refuser la réservation [RG3, RG22]', async () => {
        repo.trouverForfait.mockResolvedValueOnce({
            ...forfaitTarife,
            isActif: false,
        });
        await expect(useCase.execute(CLIENT, dto())).rejects.toThrow(
            BadRequestException,
        );

        repo.trouverForfait.mockResolvedValueOnce({
            ...forfaitTarife,
            prixActifId: null,
        });
        await expect(useCase.execute(CLIENT, dto())).rejects.toThrow(
            BadRequestException,
        );

        repo.trouverForfait.mockResolvedValueOnce(null);
        await expect(useCase.execute(CLIENT, dto())).rejects.toThrow(
            NotFoundException,
        );

        // Le prix est relu à l'instant de la confirmation
        expect(repo.trouverForfait).toHaveBeenCalledWith(
            'forfait-1',
            MAINTENANT,
        );
        expect(repo.reserverBloc).not.toHaveBeenCalled();
    });

    it('CA14 — le technicien est recalculé à la confirmation : le moins chargé parmi ceux qui ont encore le bloc libre [RG13, RG14, RG22]', async () => {
        // Au calcul initial, tech-a (premier trouvé, charge 0) aurait été
        // proposé. Depuis, il a reçu une intervention l'après-midi (1 créneau
        // réservé) : c'est tech-b, resté à 0, qui est attribué.
        repo.trouverCreneauxDeLaZone.mockResolvedValueOnce([
            ...suite('tech-a', 8, 12),
            ...suite('tech-a', 14, 15.5, {
                14: 'Deplacement',
                14.5: 'InterventionReservee',
                15: 'Deplacement',
            }),
            ...suite('tech-b', 8, 12),
        ]);

        await useCase.execute(CLIENT, dto());

        expect(repo.reserverBloc).toHaveBeenCalledWith(
            expect.objectContaining({
                technicienId: 'tech-b',
                creneauxIntervention: ['tech-b-8.5', 'tech-b-9'],
                deplacements: ['tech-b-8', 'tech-b-9.5'],
            }),
        );
    });

    it('CA19 — l’échec de l’e-mail de confirmation n’annule pas la réservation [RG25]', async () => {
        email.sendInterventionConfirmationEmail.mockRejectedValueOnce(
            new Error('SMTP indisponible'),
        );

        await expect(useCase.execute(CLIENT, dto())).resolves.toEqual({
            id: 'int-1',
            statut: 'Planifiee',
            debut: a(8, 30).toISOString(),
            fin: a(9, 30).toISOString(),
        });
    });

    it('CA21 — une adresse contenue dans aucune zone active fait refuser la réservation : la zone est déduite par le serveur [RG2]', async () => {
        // Adresse hors du triangle de la seule zone active (Villeurbanne,
        // au nord-est). Le DTO ne transporte aucune zone : le serveur ne
        // peut que la déduire du point de l'adresse, par ray casting.
        repo.trouverAdresseDuClient.mockResolvedValueOnce({
            latitude: 45.78,
            longitude: 4.89,
        });

        await expect(useCase.execute(CLIENT, dto())).rejects.toThrow(
            BadRequestException,
        );
        // Refus avant tout calcul : aucun créneau lu, rien n'est réservé
        expect(repo.trouverCreneauxDeLaZone).not.toHaveBeenCalled();
        expect(repo.reserverBloc).not.toHaveBeenCalled();
    });
});
