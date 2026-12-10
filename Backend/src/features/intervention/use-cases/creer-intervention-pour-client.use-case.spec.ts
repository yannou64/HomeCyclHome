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
import type { CreerInterventionPourClientDto } from '../dto/input/creer-intervention-pour-client.dto';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';
import { CreerInterventionPourClientUseCase } from './creer-intervention-pour-client.use-case';

// Logique de la confirmation par l'admin, repository et e-mail simulés. Ce
// qui dépend de la base (droits d'accès, filtre des interventions planifiées,
// données écrites, transaction, écriture conditionnelle, concurrence, traces)
// est testé sur PostgreSQL : test/confirmer-intervention-client.e2e-spec.ts.

const ZONE = 'zone-1';

// Horloge figée : le 01/06/2026 à 12h00 à Paris ; le lendemain est le 02/06
const AUJOURDHUI: JourCalendaire = '2026-06-01';
const DEMAIN: JourCalendaire = '2026-06-02';
const MAINTENANT = instantDuJour(AUJOURDHUI, 12 * 60);
const demain = (h: number, m = 0) => instantDuJour(DEMAIN, h * 60 + m);

// Zone triangulaire autour du point de l'adresse (ray casting)
const POINTS_ZONE = [
    { latitude: 45.76, longitude: 4.83 },
    { latitude: 45.77, longitude: 4.85 },
    { latitude: 45.75, longitude: 4.86 },
];
const POINT_ADRESSE = { latitude: 45.7578, longitude: 4.8487 };

// Créneaux d'un technicien un jour, de `debut` à `fin` exclue (heures
// décimales : 8.5 = 8h30). `statuts` remplace le statut de certaines heures.
function suite(
    jour: JourCalendaire,
    technicienId: string,
    debut: number,
    fin: number,
    statuts: Record<number, StatutCreneau> = {},
): CreneauPlanifie[] {
    const creneaux: CreneauPlanifie[] = [];
    for (let h = debut; h < fin; h += 0.5) {
        creneaux.push({
            id: `${technicienId}-${jour}-${h}`,
            technicienId,
            zoneId: ZONE,
            dateDebut: instantDuJour(jour, h * 60),
            statut: statuts[h] ?? 'Libre',
        });
    }
    return creneaux;
}

describe("US-03 Confirmer l'intervention pour le client 2.0", () => {
    let repo: Record<string, jest.Mock>;
    let email: { sendInterventionConfirmationEmail: jest.Mock };
    let useCase: CreerInterventionPourClientUseCase;

    // Création valide par défaut : le lendemain à 8h30, depuis l'onglet
    const dto = (
        surcharge: Partial<CreerInterventionPourClientDto> = {},
    ): CreerInterventionPourClientDto => ({
        clientId: 'client-1',
        adresseId: 'adresse-1',
        cycleId: 'cycle-1',
        forfaitId: 'forfait-1',
        debut: demain(8, 30).toISOString(),
        ...surcharge,
    });

    beforeEach(() => {
        jest.useFakeTimers({ now: MAINTENANT });
        repo = {
            trouverClientCreation: jest.fn().mockResolvedValue({
                id: 'client-1',
                prenom: 'Camille',
                nom: 'Durand',
                email: 'c@test.fr',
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
            listerPlanifieesDuClient: jest.fn().mockResolvedValue([]),
            trouverCreneauxDeLaZone: jest
                .fn()
                .mockResolvedValue(suite(DEMAIN, 'tech-1', 8, 12)),
            trouverInterventionAReprendre: jest.fn().mockResolvedValue(null),
            reserverBloc: jest
                .fn()
                .mockResolvedValue({ ok: true, interventionId: 'int-1' }),
            trouverClient: jest
                .fn()
                .mockResolvedValue({ email: 'c@test.fr', prenom: 'Camille' }),
            ajouterCommentaireSysteme: jest.fn().mockResolvedValue(undefined),
        };
        email = {
            sendInterventionConfirmationEmail: jest
                .fn()
                .mockResolvedValue(undefined),
        };
        useCase = new CreerInterventionPourClientUseCase(
            repo as unknown as IInterventionsRepository,
            email,
        );
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('CA03 — accepte la création pour un client qui a déjà 3 interventions planifiées [RG8]', async () => {
        // Trois interventions planifiées, aucune ne chevauche 8h30–9h30
        repo.listerPlanifieesDuClient.mockResolvedValue([
            { datePrevue: demain(14), dureeMinutes: 60 },
            { datePrevue: demain(15), dureeMinutes: 60 },
            { datePrevue: demain(16), dureeMinutes: 60 },
        ]);

        const r = await useCase.execute(dto());

        expect(r.id).toBe('int-1');
        expect(repo.reserverBloc).toHaveBeenCalledTimes(1);
    });

    it('CA04 — refuse un horaire qui chevauche une intervention planifiée du client [RG9]', async () => {
        repo.listerPlanifieesDuClient.mockResolvedValue([
            { datePrevue: demain(9), dureeMinutes: 60 },
        ]);

        const refus = useCase.execute(dto());

        await expect(refus).rejects.toBeInstanceOf(ConflictException);
        await expect(refus).rejects.toMatchObject({
            response: { code: 'CHEVAUCHEMENT' },
        });
        expect(repo.reserverBloc).not.toHaveBeenCalled();
    });

    it("CA06 — refuse un cycle ou une adresse d'un autre client [RG4]", async () => {
        repo.cycleAppartientAuClient.mockResolvedValueOnce(false);
        await expect(useCase.execute(dto())).rejects.toBeInstanceOf(
            NotFoundException,
        );

        repo.trouverAdresseDuClient.mockResolvedValueOnce(null);
        await expect(useCase.execute(dto())).rejects.toBeInstanceOf(
            NotFoundException,
        );
        expect(repo.reserverBloc).not.toHaveBeenCalled();
    });

    it('CA07 — refuse un forfait devenu inactif ou sans prix [RG11]', async () => {
        repo.trouverForfait.mockResolvedValueOnce({
            id: 'forfait-1',
            dureeMinutes: 60,
            isActif: false,
            prixActifId: 'prix-1',
        });
        await expect(useCase.execute(dto())).rejects.toBeInstanceOf(
            BadRequestException,
        );

        repo.trouverForfait.mockResolvedValueOnce({
            id: 'forfait-1',
            dureeMinutes: 60,
            isActif: true,
            prixActifId: null,
        });
        await expect(useCase.execute(dto())).rejects.toBeInstanceOf(
            BadRequestException,
        );
        expect(repo.reserverBloc).not.toHaveBeenCalled();
    });

    it("CA08 — refuse un bloc qui n'est plus à venir ou pris entre-temps : « Cet horaire n'est plus disponible » [RG11]", async () => {
        const indisponible = {
            response: {
                message: "Cet horaire n'est plus disponible",
                code: 'HORAIRE_INDISPONIBLE',
            },
        };

        // Plus à venir : il est 12h01 ; le bloc de 12h30 a son déplacement
        // aller à 12h00, déjà commencé
        jest.setSystemTime(instantDuJour(AUJOURDHUI, 12 * 60 + 1));
        repo.trouverCreneauxDeLaZone.mockResolvedValueOnce(
            suite(AUJOURDHUI, 'tech-1', 8, 16),
        );
        await expect(
            useCase.execute(
                dto({
                    debut: instantDuJour(
                        AUJOURDHUI,
                        12 * 60 + 30,
                    ).toISOString(),
                }),
            ),
        ).rejects.toMatchObject(indisponible);
        expect(repo.reserverBloc).not.toHaveBeenCalled();

        // Pris entre-temps : l'écriture conditionnelle ne réserve pas tout
        jest.setSystemTime(MAINTENANT);
        repo.reserverBloc.mockResolvedValueOnce({ ok: false });
        await expect(useCase.execute(dto())).rejects.toMatchObject(
            indisponible,
        );
    });

    it('CA09 — attribue le technicien recalculé : le moins chargé parmi ceux qui ont encore le bloc libre [RG7]', async () => {
        // tech-1 porte déjà une intervention l'après-midi ; tech-2 aucune
        repo.trouverCreneauxDeLaZone.mockResolvedValue([
            ...suite(DEMAIN, 'tech-1', 8, 17, {
                14.5: 'Deplacement',
                15: 'InterventionReservee',
                15.5: 'InterventionReservee',
                16: 'Deplacement',
            }),
            ...suite(DEMAIN, 'tech-2', 8, 12),
        ]);

        await useCase.execute(dto());

        expect(repo.reserverBloc).toHaveBeenCalledWith(
            expect.objectContaining({ technicienId: 'tech-2' }),
        );
    });

    it("CA17 — un échec de l'e-mail n'annule pas la création et s'écrit dans le commentaire partagé [RG14]", async () => {
        email.sendInterventionConfirmationEmail.mockRejectedValue(
            new Error('SMTP indisponible'),
        );

        const r = await useCase.execute(dto());

        expect(r.id).toBe('int-1');
        expect(repo.ajouterCommentaireSysteme).toHaveBeenCalledWith(
            'int-1',
            expect.stringMatching(
                /— Système : Échec de l’envoi de l’e-mail de confirmation/,
            ),
        );
    });
});
