import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import type {
    IInterventionsRepository,
    RechercheOnglet,
    ForfaitReservation,
    ZoneReservation,
    InterventionPlanifiee,
    ReservationBloc,
    ResultatReservation,
    ZoneAvecTrace,
    InterventionClient,
    DetailInterventionClient,
    EtatTransition,
    SortDuBloc,
    TransitionAAppliquer,
    SaisiePaiementLue,
    EtatControle,
    ClotureAEnregistrer,
    ControleAEnregistrer,
    InterventionTechnicien,
    EtatDeclaration,
    InterventionAReprendre,
    LigneActivite,
} from './interventions.repository.interface';
import type { CreneauPlanifie } from '../../../shared/domain/blocs';
import {
    estEtatModifieEntreTemps,
    exigerLignesModifiees,
} from '../../../shared/database/ecriture-conditionnelle';
import { ajouterAuCommentaire } from '../../../shared/database/commentaire-partage';
import { creneauxALiberer } from '../../../shared/domain/liberation-bloc';
import type {
    CouleurZone,
    StatutIntervention,
} from '../../../generated/prisma/enums';
import type { AdminInterventionListItemResponseDto } from '../dto/output/admin-intervention-list-item-response.dto';
import type { FicheIntervention } from '../dto/output/admin-intervention-detail-response.dto';
import type { CompteursInterventionsResponseDto } from '../dto/output/compteurs-interventions-response.dto';
import type { OngletInterventions } from '../dto/input/get-admin-interventions-query.dto';
import type { ClientCreationResponseDto } from '../dto/output/client-creation-response.dto';
import type { DonneesClientCreationResponseDto } from '../dto/output/donnees-client-creation-response.dto';
import {
    ajouterJours,
    instantDuJour,
    jourTravail,
    minutesDuJour,
    type JourCalendaire,
} from '../../../shared/domain/jour-travail';

// Durée d'un créneau : la fenêtre verrouillée à l'annulation s'en déduit
const DEMI_HEURE_MS = 30 * 60 * 1000;

// Zone d'une intervention, lue sur son premier créneau (le schéma V2 ne la
// fige pas sur l'intervention). Null quand ses créneaux ont été supprimés.
const ZONE_DU_PREMIER_CRENEAU = {
    select: { zone: { select: { id: true, nom_zone: true } } },
    orderBy: { date_debut: 'asc' },
    take: 1,
} satisfies Prisma.Intervention$creneauxArgs;

function zoneDe(creneaux: { zone: { id: string; nom_zone: string } }[]) {
    const zone = creneaux[0]?.zone;
    return zone ? { id: zone.id, nom: zone.nom_zone } : null;
}

// --- Supervision par l'admin (US-01 « Consulter les interventions par onglet 2.0 ») ---

// Contenu de chaque onglet (RG3). Seule définition : les listes ET les
// compteurs la lisent, et l'alerte du tableau de bord la reprend.
const CONDITION_ONGLET = {
    conflits: { statut: 'EnConflit' },
    planifies: { statut: 'Planifiee' },
    // Réalisée sans date de clôture : il n'existe pas de statut « Clôturé »
    'a-cloturer': { statut: 'Realisee', date_cloture: null },
    toutes: {},
} satisfies Record<OngletInterventions, Prisma.InterventionWhereInput>;

// Condition complète d'une recherche : l'onglet, plus les filtres de RG9,
// qui ne valent que pour « toutes ». Chaque filtre absent n'ajoute rien :
// ceux qui sont présents se combinent (ET). Seule définition : la liste et
// l'activité du mois du tableau de bord la lisent (RG10 du tableau de bord).
function whereRecherche(
    recherche: Pick<
        RechercheOnglet,
        'onglet' | 'statut' | 'technicienId' | 'zoneId' | 'du' | 'au'
    >,
): Prisma.InterventionWhereInput {
    const { onglet, statut, technicienId, zoneId, du, au } = recherche;
    if (onglet !== 'toutes') return CONDITION_ONGLET[onglet];
    return {
        ...(statut ? { statut } : {}),
        ...(technicienId ? { technicien_id: technicienId } : {}),
        // La zone se lit sur les créneaux : une intervention qui n'en a plus
        // ne sort pas avec ce filtre (écart du 07/12/2026, option A)
        ...(zoneId ? { creneaux: { some: { zone_id: zoneId } } } : {}),
        // Période en jours de Paris, bornes incluses (écart du 07/12/2026) :
        // du minuit du premier jour à Paris, jusqu'au minuit du lendemain
        // du dernier jour, exclu. Jamais un calcul de jour en UTC.
        ...(du || au
            ? {
                  date_prevue: {
                      ...(du ? { gte: instantDuJour(du, 0) } : {}),
                      ...(au
                          ? { lt: instantDuJour(ajouterJours(au, 1), 0) }
                          : {}),
                  },
              }
            : {}),
    };
}

// Les colonnes des quatre onglets (RG4), lues en une requête
const SELECT_LIGNE_ONGLET = {
    id: true,
    statut: true,
    date_prevue: true,
    date_cloture: true,
    client: { select: { prenom: true, nom: true, telephone: true } },
    adresse: {
        select: { numero: true, rue: true, code_postal: true, ville: true },
    },
    historique_prix: { select: { forfait: { select: { nom: true } } } },
    technicien: { select: { id: true, prenom: true, nom: true } },
    creneaux: ZONE_DU_PREMIER_CRENEAU,
    paiement: { select: { montant_total: true, date_paiement: true } },
} satisfies Prisma.InterventionSelect;

type LigneOnglet = Prisma.InterventionGetPayload<{
    select: typeof SELECT_LIGNE_ONGLET;
}>;

function versLigneOnglet(i: LigneOnglet): AdminInterventionListItemResponseDto {
    return {
        id: i.id,
        statut: i.statut,
        cloturee: i.date_cloture !== null,
        dateDebut: i.date_prevue.toISOString(),
        client: i.client,
        adresse: {
            numero: i.adresse.numero,
            rue: i.adresse.rue,
            codePostal: i.adresse.code_postal,
            ville: i.adresse.ville,
        },
        forfaitNom: i.historique_prix.forfait.nom,
        technicien: i.technicien,
        zone: zoneDe(i.creneaux),
        paiement: i.paiement
            ? {
                  // Decimal de Prisma → nombre pour le JSON
                  montantEncaisse: Number(i.paiement.montant_total),
                  dateEncaissement: i.paiement.date_paiement.toISOString(),
              }
            : null,
    };
}

// --- Fiche d'une intervention (US-02 « Consulter la fiche d'une intervention 2.0 ») ---

// Zone de la fiche, lue sur le premier créneau, avec sa couleur et son état ;
// null quand l'intervention n'a plus de créneau
function zoneColoree(
    creneaux: {
        zone: {
            id: string;
            nom_zone: string;
            couleur: CouleurZone;
            is_active: boolean;
        };
    }[],
): FicheIntervention['planning']['zone'] {
    const zone = creneaux[0]?.zone;
    return zone
        ? {
              id: zone.id,
              nom: zone.nom_zone,
              couleur: zone.couleur,
              isActive: zone.is_active,
          }
        : null;
}

// Ce que les quatre blocs de la fiche lisent (RG10), en une requête
// Les photos d'une fiche jointes dans un contexte (client ou technicien),
// dans l'ordre où elles ont été jointes
function photosDuContexte(
    photos: { id: string; url_s3: string; contexte: string }[],
    contexte: 'client' | 'technicien',
): { id: string; url: string }[] {
    return photos
        .filter((p) => p.contexte === contexte)
        .map((p) => ({ id: p.id, url: p.url_s3 }));
}

const SELECT_FICHE = {
    id: true,
    statut: true,
    date_prevue: true,
    date_cloture: true,
    date_creation: true,
    duree_minutes_snapshot: true,
    commentaire_client: true,
    commentaire_technicien: true,
    technicien_id: true,
    client: {
        select: { prenom: true, nom: true, telephone: true, email: true },
    },
    historique_prix: {
        select: { montant: true, forfait: { select: { nom: true } } },
    },
    cycle: {
        select: {
            libelle: true,
            marque: { select: { libelle: true } },
            type_cycle: { select: { libelle: true } },
        },
    },
    photos: {
        select: { id: true, url_s3: true, contexte: true },
        orderBy: { date_creation: 'asc' },
    },
    adresse: {
        select: {
            numero: true,
            rue: true,
            code_postal: true,
            ville: true,
            latitude: true,
            longitude: true,
        },
    },
    technicien: { select: { id: true, prenom: true, nom: true } },
    // Zone du premier créneau, avec sa couleur et son état (écart W4)
    creneaux: {
        select: {
            zone: {
                select: {
                    id: true,
                    nom_zone: true,
                    couleur: true,
                    is_active: true,
                },
            },
        },
        orderBy: { date_debut: 'asc' },
        take: 1,
    },
    paiement: {
        select: {
            montant_total: true,
            date_paiement: true,
            mode_paiement: true,
        },
    },
} satisfies Prisma.InterventionSelect;

// Ce que le technicien voit d'une intervention dans sa liste (US-01 de
// « (Technicien) Consulter mes interventions 2.0 », RG7) : jamais le
// commentaire partagé ni les photos elles-mêmes, seulement leur nombre
const SELECT_INTERVENTION_TECHNICIEN = {
    id: true,
    date_prevue: true,
    commentaire_client: true,
    historique_prix: { select: { forfait: { select: { nom: true } } } },
    client: { select: { prenom: true, nom: true } },
    cycle: {
        select: {
            marque: { select: { libelle: true } },
            type_cycle: { select: { libelle: true } },
        },
    },
    // RG7 : les photos jointes par le client, comptées par la base
    _count: { select: { photos: { where: { contexte: 'client' } } } },
    // Zone du premier créneau, avec sa couleur et son état (écart W4)
    creneaux: {
        select: {
            zone: {
                select: { nom_zone: true, couleur: true, is_active: true },
            },
        },
        orderBy: { date_debut: 'asc' },
        take: 1,
    },
} satisfies Prisma.InterventionSelect;

type LigneInterventionTechnicien = Prisma.InterventionGetPayload<{
    select: typeof SELECT_INTERVENTION_TECHNICIEN;
}>;

function versInterventionTechnicien(
    i: LigneInterventionTechnicien,
): InterventionTechnicien {
    const zone = i.creneaux[0]?.zone;
    return {
        id: i.id,
        debut: i.date_prevue,
        forfait: i.historique_prix.forfait.nom,
        zone: zone
            ? {
                  nom: zone.nom_zone,
                  couleur: zone.couleur,
                  isActive: zone.is_active,
              }
            : null,
        client: { prenom: i.client.prenom, nom: i.client.nom },
        cycle: {
            type: i.cycle.type_cycle.libelle,
            marque: i.cycle.marque.libelle,
        },
        // Un commentaire fait seulement d'espaces ne compte pas
        aCommentaire: (i.commentaire_client ?? '').trim() !== '',
        nbPhotos: i._count.photos,
    };
}

// Ce que le client voit d'une intervention (US-01 de « Suivre et annuler ») :
// jamais commentaire_technicien (RG11), du technicien seulement son prénom (RG3)
const SELECT_INTERVENTION_CLIENT = {
    id: true,
    statut: true,
    date_prevue: true,
    duree_minutes_snapshot: true,
    historique_prix: {
        select: { montant: true, forfait: { select: { nom: true } } },
    },
    cycle: { select: { libelle: true } },
    adresse: {
        select: { numero: true, rue: true, code_postal: true, ville: true },
    },
    technicien: { select: { prenom: true } },
} satisfies Prisma.InterventionSelect;

type LigneInterventionClient = Prisma.InterventionGetPayload<{
    select: typeof SELECT_INTERVENTION_CLIENT;
}>;

function versInterventionClient(
    i: LigneInterventionClient,
): InterventionClient {
    return {
        id: i.id,
        statut: i.statut,
        debut: i.date_prevue,
        dureeMinutes: i.duree_minutes_snapshot,
        forfait: i.historique_prix.forfait.nom,
        prix: Number(i.historique_prix.montant),
        cycle: i.cycle.libelle,
        adresse: {
            numero: i.adresse.numero,
            rue: i.adresse.rue,
            codePostal: i.adresse.code_postal,
            ville: i.adresse.ville,
        },
        technicienPrenom: i.technicien.prenom,
    };
}

// RG2 : un client qu'on peut choisir est un utilisateur de rôle client et
// actif (e-mail confirmé, compte non désactivé), écart du 10/12/2026
const CLIENT_ACTIF = {
    role: 'client',
    is_actif: true,
} satisfies Prisma.UtilisateurWhereInput;

// Identité d'un client renvoyée à l'admin qui lui crée une intervention
const SELECT_CLIENT_CREATION = {
    id: true,
    prenom: true,
    nom: true,
    email: true,
    telephone: true,
} satisfies Prisma.UtilisateurSelect;

@Injectable()
export class InterventionsPrismaRepository implements IInterventionsRepository {
    constructor(private readonly prisma: PrismaService) {}

    // --- Création par l'admin pour un client ---

    async rechercherClients(
        recherche: string,
        limite: number,
    ): Promise<ClientCreationResponseDto[]> {
        // RG2 : un fragment du nom, du prénom ou de l'e-mail (casse ignorée),
        // ou du téléphone ; seulement des utilisateurs de rôle client (CA09)
        const contient = { contains: recherche, mode: 'insensitive' as const };
        return this.prisma.utilisateur.findMany({
            where: {
                // Seuls les clients actifs (écart du 10/12/2026)
                ...CLIENT_ACTIF,
                OR: [
                    { nom: contient },
                    { prenom: contient },
                    { email: contient },
                    { telephone: { contains: recherche } },
                ],
            },
            orderBy: [{ nom: 'asc' }, { prenom: 'asc' }],
            take: limite,
            select: SELECT_CLIENT_CREATION,
        });
    }

    async trouverClientCreation(
        clientId: string,
    ): Promise<ClientCreationResponseDto | null> {
        return this.prisma.utilisateur.findFirst({
            where: { id: clientId, ...CLIENT_ACTIF },
            select: SELECT_CLIENT_CREATION,
        });
    }

    async trouverDonneesClient(
        clientId: string,
    ): Promise<DonneesClientCreationResponseDto | null> {
        const client = await this.prisma.utilisateur.findFirst({
            where: { id: clientId, ...CLIENT_ACTIF },
            select: {
                ...SELECT_CLIENT_CREATION,
                // RG4 : une adresse est au client tant que son lien est valide ;
                // l'adresse principale en tête
                adresses: {
                    where: { is_valide: true },
                    orderBy: [
                        { adresse_principal: 'desc' },
                        { date_creation: 'asc' },
                    ],
                    select: {
                        titre_description: true,
                        adresse: {
                            select: {
                                id: true,
                                numero: true,
                                rue: true,
                                code_postal: true,
                                ville: true,
                            },
                        },
                    },
                },
                cycles: {
                    orderBy: { date_creation: 'asc' },
                    select: {
                        id: true,
                        libelle: true,
                        marque: { select: { libelle: true } },
                        type_cycle: { select: { libelle: true } },
                    },
                },
            },
        });
        if (!client) return null;
        const { adresses, cycles, ...identite } = client;
        return {
            client: identite,
            adresses: adresses.map((l) => ({
                id: l.adresse.id,
                titre: l.titre_description,
                numero: l.adresse.numero,
                rue: l.adresse.rue,
                codePostal: l.adresse.code_postal,
                ville: l.adresse.ville,
            })),
            cycles: cycles.map((c) => ({
                id: c.id,
                libelle: c.libelle,
                marque: c.marque.libelle,
                type: c.type_cycle.libelle,
            })),
        };
    }

    async trouverInterventionAReprendre(
        interventionId: string,
    ): Promise<InterventionAReprendre | null> {
        const i = await this.prisma.intervention.findUnique({
            where: { id: interventionId },
            select: {
                statut: true,
                client_id: true,
                adresse_id: true,
                cycle_id: true,
                commentaire_client: true,
                date_prevue: true,
                historique_prix: { select: { forfait_id: true } },
            },
        });
        if (!i) return null;
        return {
            statut: i.statut,
            clientId: i.client_id,
            adresseId: i.adresse_id,
            cycleId: i.cycle_id,
            forfaitId: i.historique_prix.forfait_id,
            commentaireClient: i.commentaire_client,
            datePrevue: i.date_prevue,
        };
    }

    // --- Confirmation ---

    async listerPlanifieesDuClient(
        clientId: string,
    ): Promise<InterventionPlanifiee[]> {
        const interventions = await this.prisma.intervention.findMany({
            where: { client_id: clientId, statut: 'Planifiee' },
            select: { date_prevue: true, duree_minutes_snapshot: true },
        });
        return interventions.map((i) => ({
            datePrevue: i.date_prevue,
            dureeMinutes: i.duree_minutes_snapshot,
        }));
    }

    async cycleAppartientAuClient(
        cycleId: string,
        clientId: string,
    ): Promise<boolean> {
        const n = await this.prisma.cycle.count({
            where: { id: cycleId, utilisateur_id: clientId },
        });
        return n === 1;
    }

    async trouverMarqueEtType(
        marqueId: string,
        typeCycleId: string,
    ): Promise<{ marque: string; type: string } | null> {
        const [marque, type] = await Promise.all([
            this.prisma.marque.findUnique({
                where: { id: marqueId },
                select: { libelle: true },
            }),
            this.prisma.typeCycle.findUnique({
                where: { id: typeCycleId },
                select: { libelle: true },
            }),
        ]);
        return marque && type
            ? { marque: marque.libelle, type: type.libelle }
            : null;
    }

    async trouverAdresseDuClient(
        adresseId: string,
        clientId: string,
    ): Promise<{ latitude: number; longitude: number } | null> {
        // Une adresse est partagée : c'est le lien PeutSeSituer, encore
        // valide, qui dit qu'elle appartient au client
        const lien = await this.prisma.peutSeSituer.findFirst({
            where: {
                adresse_id: adresseId,
                utilisateur_id: clientId,
                is_valide: true,
            },
            select: {
                adresse: { select: { latitude: true, longitude: true } },
            },
        });
        return lien
            ? {
                  latitude: Number(lien.adresse.latitude),
                  longitude: Number(lien.adresse.longitude),
              }
            : null;
    }

    async trouverZonesActives(): Promise<ZoneAvecTrace[]> {
        const zones = await this.prisma.zone.findMany({
            where: { is_active: true },
            select: {
                id: true,
                points: {
                    orderBy: { ordre: 'asc' },
                    select: { latitude: true, longitude: true },
                },
            },
        });
        return zones.map((z) => ({
            id: z.id,
            points: z.points.map((p) => ({
                latitude: Number(p.latitude),
                longitude: Number(p.longitude),
            })),
        }));
    }

    async trouverClient(
        clientId: string,
    ): Promise<{ email: string; prenom: string } | null> {
        return this.prisma.utilisateur.findUnique({
            where: { id: clientId },
            select: { email: true, prenom: true },
        });
    }

    async reserverBloc(d: ReservationBloc): Promise<ResultatReservation> {
        try {
            // Tout ou rien (RG23) : une exception dans le callback annule
            // toutes les écritures, cycle et adresse compris (CA18)
            const interventionId = await this.prisma.$transaction(
                async (tx) => {
                    // Cycle nouveau : créé pour ce client (CA12)
                    const cycleId =
                        'cycleId' in d.cycle
                            ? d.cycle.cycleId
                            : (
                                  await tx.cycle.create({
                                      data: {
                                          libelle: d.cycle.nouveau.libelle,
                                          utilisateur_id: d.clientId,
                                          marque_id: d.cycle.nouveau.marqueId,
                                          type_cycle_id:
                                              d.cycle.nouveau.typeCycleId,
                                      },
                                      select: { id: true },
                                  })
                              ).id;

                    // Adresse autocomplétée : retrouvée par son google_place_id
                    // ou créée, puis reliée au client s'il ne l'est pas (CA13)
                    let adresseId: string;
                    if ('adresseId' in d.adresse) {
                        adresseId = d.adresse.adresseId;
                    } else {
                        const a = d.adresse.nouvelle;
                        adresseId = (
                            await tx.adresse.upsert({
                                where: { google_place_id: a.googlePlaceId },
                                update: {},
                                create: {
                                    numero: a.numero,
                                    rue: a.rue,
                                    code_postal: a.codePostal,
                                    ville: a.ville,
                                    latitude: a.latitude,
                                    longitude: a.longitude,
                                    google_place_id: a.googlePlaceId,
                                },
                                select: { id: true },
                            })
                        ).id;
                        const dejaReliee = await tx.peutSeSituer.count({
                            where: {
                                utilisateur_id: d.clientId,
                                adresse_id: adresseId,
                                is_valide: true,
                            },
                        });
                        if (dejaReliee === 0) {
                            await tx.peutSeSituer.create({
                                data: {
                                    utilisateur_id: d.clientId,
                                    adresse_id: adresseId,
                                },
                            });
                        }
                    }

                    // L'intervention naît Planifiée, avec prix, durée, technicien,
                    // date et heure figés (RG24, CA15)
                    const intervention = await tx.intervention.create({
                        data: {
                            statut: 'Planifiee',
                            client_id: d.clientId,
                            technicien_id: d.technicienId,
                            cycle_id: cycleId,
                            adresse_id: adresseId,
                            historique_prix_forfait_id: d.prixId,
                            duree_minutes_snapshot: d.dureeMinutes,
                            date_prevue: d.datePrevue,
                            commentaire_client: d.commentaire,
                        },
                        select: { id: true },
                    });

                    // Écriture conditionnelle (CA16, CA17) : les créneaux
                    // d'intervention ne sont réservés que s'ils sont encore
                    // Libres ; s'il en manque un, exception → rollback
                    exigerLignesModifiees(
                        await tx.creneau.updateMany({
                            where: {
                                id: { in: d.creneauxIntervention },
                                technicien_id: d.technicienId,
                                statut: 'Libre',
                            },
                            data: {
                                statut: 'InterventionReservee',
                                intervention_id: intervention.id,
                            },
                        }),
                        d.creneauxIntervention.length,
                    );

                    // Déplacements : un Libre passe Déplacement, un Déplacement
                    // déjà posé est conservé (RG10). Un créneau réservé entre-temps
                    // ne remplit plus la condition → rollback.
                    exigerLignesModifiees(
                        await tx.creneau.updateMany({
                            where: {
                                id: { in: d.deplacements },
                                technicien_id: d.technicienId,
                                statut: { in: ['Libre', 'Deplacement'] },
                            },
                            data: {
                                statut: 'Deplacement',
                                intervention_id: null,
                            },
                        }),
                        d.deplacements.length,
                    );

                    // Création par l'admin : les traces, dans la même
                    // transaction (séquence de l'US-03, étape 15). Aucun lien
                    // en base entre les deux interventions : seul le texte
                    // les relie.
                    if (d.traces) {
                        await ajouterAuCommentaire(
                            tx,
                            intervention.id,
                            d.traces.nouvelle,
                        );
                        if (d.traces.ancienne) {
                            await ajouterAuCommentaire(
                                tx,
                                d.traces.ancienne.interventionId,
                                d.traces.ancienne.entree,
                            );
                        }
                    }

                    return intervention.id;
                },
            );
            return { ok: true, interventionId };
        } catch (err) {
            // L'état des créneaux a changé : le use case répond par le refus
            // « Cet horaire n'est plus disponible »
            if (estEtatModifieEntreTemps(err)) return { ok: false };
            throw err;
        }
    }

    async ajouterCommentaireSysteme(
        interventionId: string,
        entree: string,
    ): Promise<void> {
        // Concaténation en tête, en une requête SQL (brique partagée)
        await ajouterAuCommentaire(this.prisma, interventionId, entree);
    }

    // --- Réservation ---

    async compterPlanifieesDuClient(clientId: string): Promise<number> {
        // Le filtre fait la règle RG19 : seul le statut Planifiée compte, et
        // seulement pour ce client
        return this.prisma.intervention.count({
            where: { client_id: clientId, statut: 'Planifiee' },
        });
    }

    async trouverZone(zoneId: string): Promise<ZoneReservation | null> {
        const zone = await this.prisma.zone.findUnique({
            where: { id: zoneId },
            select: { id: true, is_active: true },
        });
        return zone ? { id: zone.id, isActive: zone.is_active } : null;
    }

    async trouverForfait(
        forfaitId: string,
        a: Date,
    ): Promise<ForfaitReservation | null> {
        const forfait = await this.prisma.forfait.findUnique({
            where: { id: forfaitId },
            select: {
                id: true,
                duree_minutes: true,
                is_actif: true,
                // Prix actif à l'instant `a` : commencé, et pas encore fini
                // (date_fin vide ou postérieure). Un prix programmé pour plus
                // tard n'est pas encore actif.
                historique_prix: {
                    where: {
                        date_debut: { lte: a },
                        OR: [{ date_fin: null }, { date_fin: { gt: a } }],
                    },
                    orderBy: { date_debut: 'desc' },
                    take: 1,
                    select: { id: true },
                },
            },
        });
        if (!forfait) return null;
        return {
            id: forfait.id,
            dureeMinutes: forfait.duree_minutes,
            isActif: forfait.is_actif,
            prixActifId: forfait.historique_prix[0]?.id ?? null,
        };
    }

    async trouverCreneauxDeLaZone(
        zoneId: string,
        debut: Date,
        fin: Date,
    ): Promise<CreneauPlanifie[]> {
        // Bornes déjà calculées en jours de Paris par le use case : ici, une
        // simple plage d'instants UTC, [debut, fin[.
        const creneaux = await this.prisma.creneau.findMany({
            where: { zone_id: zoneId, date_debut: { gte: debut, lt: fin } },
            // Heure puis technicien : un ordre stable, qui fait le « premier
            // trouvé » de RG13 à charge égale
            orderBy: [{ date_debut: 'asc' }, { technicien_id: 'asc' }],
            select: {
                id: true,
                technicien_id: true,
                zone_id: true,
                date_debut: true,
                statut: true,
            },
        });
        return creneaux.map((c) => ({
            id: c.id,
            technicienId: c.technicien_id,
            zoneId: c.zone_id,
            dateDebut: c.date_debut,
            statut: c.statut,
        }));
    }

    // --- Annulation par le client ---

    async trouverInterventionAAnnuler(interventionId: string): Promise<{
        clientId: string;
        statut: StatutIntervention;
        datePrevue: Date;
    } | null> {
        const i = await this.prisma.intervention.findUnique({
            where: { id: interventionId },
            select: { client_id: true, statut: true, date_prevue: true },
        });
        return i
            ? {
                  clientId: i.client_id,
                  statut: i.statut,
                  datePrevue: i.date_prevue,
              }
            : null;
    }

    async annulerIntervention(d: {
        interventionId: string;
        statutAttendu: StatutIntervention;
        entreeCommentaire: string;
    }): Promise<{ ok: boolean }> {
        try {
            // Tout ou rien (RG7, CA16) : statut, créneaux et commentaire
            await this.prisma.$transaction(async (tx) => {
                // 1. Écriture conditionnelle (CA15) : Annulée seulement si le
                //    statut est encore celui que le use case a lu
                exigerLignesModifiees(
                    await tx.intervention.updateMany({
                        where: {
                            id: d.interventionId,
                            statut: d.statutAttendu,
                        },
                        data: { statut: 'Annulee' },
                    }),
                );

                // 2. Libération du bloc, s'il en a encore un (CA11)
                await this.traiterBloc(tx, d.interventionId, 'libere');

                // 3. Trace dans le commentaire partagé (RG8, CA12)
                exigerLignesModifiees({
                    count: await ajouterAuCommentaire(
                        tx,
                        d.interventionId,
                        d.entreeCommentaire,
                    ),
                });
            });
            return { ok: true };
        } catch (err) {
            // Le statut a changé entre la lecture et l'écriture
            if (estEtatModifieEntreTemps(err)) return { ok: false };
            throw err;
        }
    }

    // --- Suivi par le client ---

    // --- Déclaration par le technicien ---

    async trouverEtatDeclaration(id: string): Promise<EtatDeclaration | null> {
        // Lecture légère : ce que les contrôles d'accès lisent, et le prix
        // figé que l'écran affiche (RG1, RG2, RG3)
        const i = await this.prisma.intervention.findUnique({
            where: { id },
            select: {
                technicien_id: true,
                statut: true,
                date_prevue: true,
                historique_prix: { select: { montant: true } },
            },
        });
        if (!i) return null;
        return {
            technicienId: i.technicien_id,
            statut: i.statut,
            datePrevue: i.date_prevue,
            // Decimal de Prisma → nombre (montants au centime)
            prixFige: Number(i.historique_prix.montant),
        };
    }

    async listerPlanifieesDuTechnicien(
        technicienId: string,
    ): Promise<InterventionTechnicien[]> {
        // RG3 : les siennes seulement ; RG4 : les Planifiées seulement. Lue
        // à chaque appel, sans cache (RG14). Le tri est fait par le use case.
        const lignes = await this.prisma.intervention.findMany({
            where: { technicien_id: technicienId, statut: 'Planifiee' },
            select: SELECT_INTERVENTION_TECHNICIEN,
        });
        return lignes.map(versInterventionTechnicien);
    }

    async getInterventionsByClientId(
        clientId: string,
    ): Promise<InterventionClient[]> {
        const interventions = await this.prisma.intervention.findMany({
            where: { client_id: clientId },
            select: SELECT_INTERVENTION_CLIENT,
        });
        return interventions.map(versInterventionClient);
    }

    async trouverDetailIntervention(
        interventionId: string,
    ): Promise<DetailInterventionClient | null> {
        const i = await this.prisma.intervention.findUnique({
            where: { id: interventionId },
            select: {
                ...SELECT_INTERVENTION_CLIENT,
                client_id: true,
                commentaire_client: true,
                // RG11 : seules les photos jointes par le client lui-même
                photos: {
                    where: { contexte: 'client' },
                    orderBy: { date_creation: 'asc' },
                    select: { id: true, url_s3: true },
                },
            },
        });
        if (!i) return null;
        return {
            ...versInterventionClient(i),
            clientId: i.client_id,
            commentaire: i.commentaire_client,
            photos: i.photos.map((ph) => ({ id: ph.id, url: ph.url_s3 })),
        };
    }

    async findInterventionsOnglet(recherche: RechercheOnglet): Promise<{
        interventions: AdminInterventionListItemResponseDto[];
        total: number;
    }> {
        const { onglet, page, taille, maintenant } = recherche;
        const where = whereRecherche(recherche);
        // Position de la première ligne de la page demandée
        const debut = (page - 1) * taille;

        // Conflits, Planifiés, À clôturer : un seul tri, par date croissante
        // (RG7 : la plus proche, ou la plus ancienne, en premier). L'id
        // départage deux dates égales : l'ordre reste stable d'une page à l'autre.
        if (onglet !== 'toutes') {
            const [lignes, total] = await this.prisma.$transaction([
                this.prisma.intervention.findMany({
                    where,
                    select: SELECT_LIGNE_ONGLET,
                    orderBy: [{ date_prevue: 'asc' }, { id: 'asc' }],
                    skip: debut,
                    take: taille,
                }),
                this.prisma.intervention.count({ where }),
            ]);
            return { interventions: lignes.map(versLigneOnglet), total };
        }

        // Toutes (RG7) : les à venir par date croissante, PUIS les passées par
        // date décroissante. Un seul ORDER BY ne sait pas trier deux groupes
        // dans deux sens différents. On voit donc la liste comme deux listes
        // bout à bout, chacune triée par la base, et on découpe la page dedans :
        //   [ à venir (nbAVenir lignes) | passées ]
        //            ^ debut tombe ici ou là
        // La pagination reste faite par la base (skip / take), jamais en
        // mémoire sur toute la liste.
        const aVenir: Prisma.InterventionWhereInput = {
            AND: [where, { date_prevue: { gte: maintenant } }],
        };
        const passees: Prisma.InterventionWhereInput = {
            AND: [where, { date_prevue: { lt: maintenant } }],
        };
        const [nbAVenir, nbPassees] = await this.prisma.$transaction([
            this.prisma.intervention.count({ where: aVenir }),
            this.prisma.intervention.count({ where: passees }),
        ]);

        const lignes: LigneOnglet[] = [];
        // 1. La page commence dans les à venir : on en prend ce qui reste
        if (debut < nbAVenir) {
            lignes.push(
                ...(await this.prisma.intervention.findMany({
                    where: aVenir,
                    select: SELECT_LIGNE_ONGLET,
                    orderBy: [{ date_prevue: 'asc' }, { id: 'asc' }],
                    skip: debut,
                    take: taille,
                })),
            );
        }
        // 2. La page n'est pas pleine : on la complète avec les passées, en
        // sautant celles déjà montrées sur les pages précédentes
        const reste = taille - lignes.length;
        if (reste > 0) {
            lignes.push(
                ...(await this.prisma.intervention.findMany({
                    where: passees,
                    select: SELECT_LIGNE_ONGLET,
                    orderBy: [{ date_prevue: 'desc' }, { id: 'asc' }],
                    skip: Math.max(0, debut - nbAVenir),
                    take: reste,
                })),
            );
        }

        return {
            interventions: lignes.map(versLigneOnglet),
            total: nbAVenir + nbPassees,
        };
    }

    async compterParOnglet(): Promise<CompteursInterventionsResponseDto> {
        // Les mêmes conditions que les listes (CONDITION_ONGLET) : un compteur
        // ne peut pas dire autre chose que son onglet.
        const [conflits, planifies, aCloturer] = await this.prisma.$transaction(
            [
                this.prisma.intervention.count({
                    where: CONDITION_ONGLET.conflits,
                }),
                this.prisma.intervention.count({
                    where: CONDITION_ONGLET.planifies,
                }),
                this.prisma.intervention.count({
                    where: CONDITION_ONGLET['a-cloturer'],
                }),
            ],
        );
        return { conflits, planifies, aCloturer };
    }

    async trouverActivite(
        du: JourCalendaire,
        au: JourCalendaire,
    ): Promise<LigneActivite[]> {
        // La condition de la liste « Toutes » filtrée sur la période (jours
        // de Paris, bornes incluses) : la card et la liste qu'elle ouvre
        // comptent les mêmes interventions (RG10 du tableau de bord)
        const lignes = await this.prisma.intervention.findMany({
            where: whereRecherche({ onglet: 'toutes', du, au }),
            select: {
                statut: true,
                date_prevue: true,
                date_cloture: true,
                historique_prix: { select: { montant: true } },
                paiement: { select: { montant_total: true } },
            },
        });
        // Decimal (PostgreSQL) → nombre, comme le reste du repository
        return lignes.map((i) => ({
            statut: i.statut,
            datePrevue: i.date_prevue,
            cloturee: i.date_cloture !== null,
            prixFige: Number(i.historique_prix.montant),
            montantEncaisse: i.paiement
                ? Number(i.paiement.montant_total)
                : null,
        }));
    }

    async trouverEtatPhotos(interventionId: string): Promise<{
        clientId: string;
        statut: StatutIntervention;
        nbPhotos: number;
    } | null> {
        const i = await this.prisma.intervention.findUnique({
            where: { id: interventionId },
            select: {
                client_id: true,
                statut: true,
                // Cumul de RG10 : toutes les photos, quel que soit leur contexte
                _count: { select: { photos: true } },
            },
        });
        return i
            ? {
                  clientId: i.client_id,
                  statut: i.statut,
                  nbPhotos: i._count.photos,
              }
            : null;
    }

    async createPhotos(
        interventionId: string,
        photos: { urlS3: string; cleS3: string }[],
        contexte: 'client' | 'technicien',
    ): Promise<void> {
        await this.prisma.photo.createMany({
            data: photos.map((p) => ({
                url_s3: p.urlS3,
                cle_s3: p.cleS3,
                contexte,
                intervention_id: interventionId,
            })),
        });
    }

    async findFicheIntervention(id: string): Promise<FicheIntervention | null> {
        const i = await this.prisma.intervention.findUnique({
            where: { id },
            select: SELECT_FICHE,
        });
        if (!i) return null;

        return {
            id: i.id,
            statut: i.statut,
            cloturee: i.date_cloture !== null,
            dateCloture: i.date_cloture?.toISOString() ?? null,
            // RG10 : la date de réservation, sous le titre (écart W1)
            dateReservation: i.date_creation.toISOString(),
            dateDebut: i.date_prevue.toISOString(),
            dureeMinutes: i.duree_minutes_snapshot,
            client: i.client,
            forfaitNom: i.historique_prix.forfait.nom,
            cycle: {
                libelle: i.cycle.libelle,
                marque: i.cycle.marque.libelle,
                type: i.cycle.type_cycle.libelle,
            },
            commentaireClient: i.commentaire_client,
            // Les photos du client seulement, pas celles du technicien
            photosClient: photosDuContexte(i.photos, 'client'),
            // RG10 : celles du technicien, près du commentaire partagé,
            // dans une liste à part (écart W2)
            photosTechnicien: photosDuContexte(i.photos, 'technicien'),
            planning: {
                zone: zoneColoree(i.creneaux),
                adresse: {
                    numero: i.adresse.numero,
                    rue: i.adresse.rue,
                    codePostal: i.adresse.code_postal,
                    ville: i.adresse.ville,
                    latitude: Number(i.adresse.latitude),
                    longitude: Number(i.adresse.longitude),
                },
                technicien: i.technicien,
                journee: await this.journeeDuBloc(i.id, i.technicien_id),
            },
            prixFige: Number(i.historique_prix.montant),
            paiement: i.paiement
                ? {
                      montantEncaisse: Number(i.paiement.montant_total),
                      dateEncaissement: i.paiement.date_paiement.toISOString(),
                      modePaiement: i.paiement.mode_paiement,
                  }
                : null,
            commentairePartage: i.commentaire_technicien,
        };
    }

    // Journée de la fiche (RG10, écart du 07/12/2026) : le seul bloc de
    // l'intervention, c'est-à-dire ses créneaux réservés et les deux
    // déplacements qui les encadrent. Les autres créneaux du technicien ce
    // jour-là ne sont pas lus. Null quand l'intervention n'a plus de créneau.
    private async journeeDuBloc(
        interventionId: string,
        technicienId: string,
    ): Promise<FicheIntervention['planning']['journee']> {
        const reserves = await this.prisma.creneau.findMany({
            where: { intervention_id: interventionId },
            select: { date_debut: true },
            orderBy: { date_debut: 'asc' },
        });
        if (reserves.length === 0) return null;

        // Les déplacements sont la demi-heure juste avant le premier créneau
        // réservé et celle juste après le dernier
        const avant = new Date(
            reserves[0].date_debut.getTime() - DEMI_HEURE_MS,
        );
        const apres = new Date(
            reserves[reserves.length - 1].date_debut.getTime() + DEMI_HEURE_MS,
        );
        const creneaux = await this.prisma.creneau.findMany({
            where: {
                technicien_id: technicienId,
                OR: [
                    { intervention_id: interventionId },
                    {
                        statut: 'Deplacement',
                        date_debut: { in: [avant, apres] },
                    },
                ],
            },
            select: { id: true, date_debut: true, statut: true },
            orderBy: { date_debut: 'asc' },
        });

        return {
            // Le jour de Paris du bloc, jamais le jour UTC
            date: jourTravail(reserves[0].date_debut),
            creneaux: creneaux.map((c) => ({
                id: c.id,
                debut: minutesDuJour(c.date_debut),
                statut: c.statut,
            })),
        };
    }

    async ajouterCommentaire(
        id: string,
        entree: string,
    ): Promise<string | null> {
        // Ajout puis relecture dans une même transaction : la réponse montre
        // le commentaire tel que cet ajout l'a laissé. L'ajout lui-même est
        // une seule requête SQL qui concatène en tête (brique partagée) : le
        // texte déjà présent n'est jamais relu pour être réécrit (RG14).
        return this.prisma.$transaction(async (tx) => {
            const modifiees = await ajouterAuCommentaire(tx, id, entree);
            if (modifiees === 0) return null; // intervention inexistante
            const i = await tx.intervention.findUniqueOrThrow({
                where: { id },
                select: { commentaire_technicien: true },
            });
            return i.commentaire_technicien;
        });
    }

    // --- Modification du statut par l'admin ---

    async trouverEtatTransition(id: string): Promise<EtatTransition | null> {
        // Une seule requête : le nombre de créneaux qui référencent encore
        // l'intervention suffit (« avec » ou « sans créneau », RG2, RG3)
        const i = await this.prisma.intervention.findUnique({
            where: { id },
            select: {
                statut: true,
                date_cloture: true,
                date_prevue: true,
                _count: { select: { creneaux: true } },
            },
        });
        if (!i) return null;
        return {
            statut: i.statut,
            aDesCreneaux: i._count.creneaux > 0,
            cloturee: i.date_cloture !== null,
            datePrevue: i.date_prevue,
        };
    }

    async appliquerTransition(
        d: TransitionAAppliquer,
    ): Promise<{ ok: boolean }> {
        try {
            // Tout ou rien (RG11) : statut, créneaux, paiement et commentaire
            await this.prisma.$transaction(async (tx) => {
                // 1. Écriture conditionnelle : le statut ne change que s'il
                //    vaut encore celui que l'admin voyait, et si l'intervention
                //    n'a pas été clôturée entre-temps (RG3, RG11). La ligne
                //    reste verrouillée jusqu'à la fin de la transaction.
                exigerLignesModifiees(
                    await tx.intervention.updateMany({
                        where: {
                            id: d.interventionId,
                            statut: d.statutAttendu,
                            date_cloture: null,
                        },
                        data: { statut: d.nouveauStatut },
                    }),
                );

                // 2. En conflit vers Planifiée ou Réalisée : des créneaux
                //    doivent rester (écart E7). Verrou sur les créneaux de
                //    l'intervention : une libération du planning en cours
                //    attend la fin de cette transaction, ou l'a précédée et
                //    n'en a laissé aucun (pattern « verrou de période »).
                if (d.exigerCreneaux) {
                    const restants = await tx.$queryRaw<{ id: string }[]>`
                        SELECT id FROM "Creneaux"
                        WHERE intervention_id = ${d.interventionId}
                        FOR UPDATE
                    `;
                    // Aucun : même refus qu'un statut changé entre-temps
                    exigerLignesModifiees({
                        count: restants.length > 0 ? 1 : 0,
                    });
                }

                // 3. Le bloc, sauf un déplacement partagé : Libre (Annulée
                //    par l'admin, RG8) ou supprimé (annulation par le
                //    technicien) ; sans créneau, rien à faire
                if (d.bloc !== 'conserve') {
                    await this.traiterBloc(tx, d.interventionId, d.bloc);
                }

                // 4. Réalisée : un seul paiement par intervention (clé unique
                //    sur intervention_id) ; après un litige, la saisie
                //    remplace le paiement existant, jamais un second (RG5)
                if (d.paiement) {
                    const champs = {
                        montant_total: d.paiement.montant,
                        mode_paiement: d.paiement.mode,
                        date_paiement: d.paiement.date,
                    };
                    await tx.paiement.upsert({
                        where: { intervention_id: d.interventionId },
                        create: {
                            intervention_id: d.interventionId,
                            ...champs,
                        },
                        update: champs,
                    });
                }

                // 5. Trace en tête du commentaire partagé (RG10)
                exigerLignesModifiees({
                    count: await ajouterAuCommentaire(
                        tx,
                        d.interventionId,
                        d.entreeCommentaire,
                    ),
                });
            });
            return { ok: true };
        } catch (err) {
            // L'état a changé entre la lecture et l'écriture
            if (estEtatModifieEntreTemps(err)) return { ok: false };
            throw err;
        }
    }

    async trouverSaisiePaiement(id: string): Promise<SaisiePaiementLue | null> {
        const i = await this.prisma.intervention.findUnique({
            where: { id },
            select: {
                historique_prix: { select: { montant: true } },
                paiement: {
                    select: {
                        montant_total: true,
                        mode_paiement: true,
                        date_paiement: true,
                    },
                },
            },
        });
        if (!i) return null;
        return {
            prixFige: Number(i.historique_prix.montant),
            paiement: i.paiement
                ? {
                      montant: Number(i.paiement.montant_total),
                      mode: i.paiement.mode_paiement,
                      date: i.paiement.date_paiement,
                  }
                : null,
        };
    }

    async trouverEtatControle(id: string): Promise<EtatControle | null> {
        const i = await this.prisma.intervention.findUnique({
            where: { id },
            select: {
                statut: true,
                date_cloture: true,
                historique_prix: { select: { montant: true } },
                paiement: {
                    select: {
                        montant_total: true,
                        mode_paiement: true,
                        date_paiement: true,
                    },
                },
            },
        });
        if (!i) return null;
        return {
            statut: i.statut,
            cloturee: i.date_cloture !== null,
            prixFige: Number(i.historique_prix.montant),
            paiement: i.paiement
                ? {
                      montant: Number(i.paiement.montant_total),
                      mode: i.paiement.mode_paiement,
                      date: i.paiement.date_paiement,
                  }
                : null,
        };
    }

    async enregistrerControle(
        d: ControleAEnregistrer,
    ): Promise<{ ok: boolean }> {
        try {
            // Tout ou rien (RG13) : paiement et commentaire
            await this.prisma.$transaction(async (tx) => {
                // 1. Écriture conditionnelle sur l'intervention : encore
                //    Réalisée et non clôturée (RG5). date_maj est écrite
                //    pour que la ligne soit réellement modifiée : elle reste
                //    verrouillée jusqu'à la fin de la transaction, et une
                //    transition, une clôture ou un autre contrôle simultané
                //    attend, puis ne la trouve plus dans l'état attendu.
                exigerLignesModifiees(
                    await tx.intervention.updateMany({
                        where: {
                            id: d.interventionId,
                            statut: 'Realisee',
                            date_cloture: null,
                        },
                        data: { date_maj: new Date() },
                    }),
                );

                // 2. Le paiement n'est remplacé que s'il vaut encore celui
                //    que le serveur a lu : un autre admin a pu le corriger
                //    entre la lecture et l'écriture (RG13). Un seul paiement
                //    par intervention (clé unique) : remplacé, jamais doublé.
                const champs = d.paiement && {
                    montant_total: d.paiement.montant,
                    mode_paiement: d.paiement.mode,
                    date_paiement: d.paiement.date,
                };
                if (champs && d.paiementLu) {
                    exigerLignesModifiees(
                        await tx.paiement.updateMany({
                            where: {
                                intervention_id: d.interventionId,
                                montant_total: d.paiementLu.montant,
                                mode_paiement: d.paiementLu.mode,
                                date_paiement: d.paiementLu.date,
                            },
                            data: champs,
                        }),
                    );
                } else if (champs) {
                    // Aucun paiement lu (une Réalisée en a toujours un,
                    // RG5 de « Modifier le statut ») : s'il en est apparu
                    // un entre-temps, la clé unique refuse le second
                    await tx.paiement.create({
                        data: { intervention_id: d.interventionId, ...champs },
                    });
                }

                // 3. Trace en tête du commentaire partagé (RG6)
                exigerLignesModifiees({
                    count: await ajouterAuCommentaire(
                        tx,
                        d.interventionId,
                        d.entreeCommentaire,
                    ),
                });
            });
            return { ok: true };
        } catch (err) {
            // L'état a changé entre la lecture et l'écriture
            if (estEtatModifieEntreTemps(err)) return { ok: false };
            // Clé unique : un paiement est apparu entre-temps (P2002)
            if (
                err instanceof Prisma.PrismaClientKnownRequestError &&
                err.code === 'P2002'
            ) {
                return { ok: false };
            }
            throw err;
        }
    }

    async cloturer(d: ClotureAEnregistrer): Promise<{ ok: boolean }> {
        try {
            // Tout ou rien (RG8, RG13) : date de clôture et commentaire,
            // justification comprise
            await this.prisma.$transaction(async (tx) => {
                // 1. Écriture conditionnelle : la date n'est posée que si
                //    l'intervention est encore Réalisée et non clôturée
                //    (RG3, RG7). La ligne reste verrouillée jusqu'à la fin
                //    de la transaction.
                exigerLignesModifiees(
                    await tx.intervention.updateMany({
                        where: {
                            id: d.interventionId,
                            statut: 'Realisee',
                            date_cloture: null,
                        },
                        data: { date_cloture: d.cloture },
                    }),
                );

                // 2. Le montant encaissé est encore celui sur lequel le
                //    serveur a calculé l'écart (RG8, RG13). Lu après le
                //    verrou : une correction écrit d'abord l'intervention
                //    (enregistrerControle), donc elle est soit déjà validée,
                //    et visible ici, soit en attente derrière ce verrou.
                exigerLignesModifiees({
                    count: await tx.paiement.count({
                        where: {
                            intervention_id: d.interventionId,
                            montant_total: d.montantLu,
                        },
                    }),
                });

                // 3. Trace en tête du commentaire partagé (RG8, RG12)
                exigerLignesModifiees({
                    count: await ajouterAuCommentaire(
                        tx,
                        d.interventionId,
                        d.entreeCommentaire,
                    ),
                });
            });
            return { ok: true };
        } catch (err) {
            // L'état a changé entre la lecture et l'écriture
            if (estEtatModifieEntreTemps(err)) return { ok: false };
            throw err;
        }
    }

    async retirerCloture(d: {
        interventionId: string;
        entreeCommentaire: string;
    }): Promise<{ ok: boolean }> {
        try {
            // Tout ou rien (RG13) : date de clôture et commentaire
            await this.prisma.$transaction(async (tx) => {
                // 1. Écriture conditionnelle : la date n'est vidée que si
                //    l'intervention est encore Réalisée et clôturée (RG11).
                //    De deux levées simultanées, la seconde attend le
                //    verrou de la ligne, puis ne la trouve plus clôturée :
                //    0 ligne, refusé (RG13).
                exigerLignesModifiees(
                    await tx.intervention.updateMany({
                        where: {
                            id: d.interventionId,
                            statut: 'Realisee',
                            date_cloture: { not: null },
                        },
                        data: { date_cloture: null },
                    }),
                );

                // 2. Trace en tête du commentaire partagé (RG12). Le texte
                //    déjà écrit, justification comprise, n'est jamais
                //    réécrit (RG8)
                exigerLignesModifiees({
                    count: await ajouterAuCommentaire(
                        tx,
                        d.interventionId,
                        d.entreeCommentaire,
                    ),
                });
            });
            return { ok: true };
        } catch (err) {
            // Non clôturée, ou déjà rouverte entre-temps
            if (estEtatModifieEntreTemps(err)) return { ok: false };
            throw err;
        }
    }

    /**
     * Retire le bloc d'une intervention, dans la transaction de l'appelant :
     * ses créneaux d'intervention et ses deux déplacements, sauf un
     * déplacement partagé avec une voisine (règle pure creneauxALiberer),
     * qui reste Déplacement. Sans créneau, rien n'est fait.
     * - `libere` : ils redeviennent Libres, liens vidés (annulation du
     *   client et de l'admin) ;
     * - `supprime` : ils sont supprimés, y compris ceux déjà passés
     *   (annulation par le technicien, indisponible : RG8 de « Annuler une
     *   intervention ou signaler un problème »).
     */
    private async traiterBloc(
        tx: Prisma.TransactionClient,
        interventionId: string,
        sort: Exclude<SortDuBloc, 'conserve'>,
    ): Promise<void> {
        const propres = await tx.creneau.findMany({
            where: { intervention_id: interventionId },
            select: { technicien_id: true, date_debut: true },
            orderBy: { date_debut: 'asc' },
        });
        if (propres.length > 0) {
            // Fenêtre : le bloc, ses deux déplacements et le créneau
            // au-delà de chacun, où se lit le partage (écart F4)
            const technicienId = propres[0].technicien_id;
            const debut = new Date(
                propres[0].date_debut.getTime() - 2 * DEMI_HEURE_MS,
            );
            const fin = new Date(
                propres[propres.length - 1].date_debut.getTime() +
                    3 * DEMI_HEURE_MS,
            );
            // Verrou : une réservation qui réutiliserait un de ces
            // déplacements attend la fin de l'annulation ; ce qui est
            // lu ensuite est à jour (pattern « verrou de période »)
            await tx.$queryRaw`
                SELECT id FROM "Creneaux"
                WHERE technicien_id = ${technicienId}
                  AND date_debut >= ${debut}
                  AND date_debut < ${fin}
                FOR UPDATE
            `;
            const autour = await tx.creneau.findMany({
                where: {
                    technicien_id: technicienId,
                    date_debut: { gte: debut, lt: fin },
                },
                select: {
                    id: true,
                    date_debut: true,
                    statut: true,
                    intervention_id: true,
                },
            });
            const ids = creneauxALiberer(
                autour.map((c) => ({
                    id: c.id,
                    dateDebut: c.date_debut,
                    statut: c.statut,
                    interventionId: c.intervention_id,
                })),
                interventionId,
            );
            // Lus sous verrou : chacun doit être traité, sinon l'état a
            // changé et la transaction est annulée
            exigerLignesModifiees(
                sort === 'supprime'
                    ? // Supprimés : le technicien n'est pas disponible, ils
                      // ne doivent pas redevenir réservables
                      await tx.creneau.deleteMany({
                          where: { id: { in: ids } },
                      })
                    : // Libres, et lien vers l'intervention vidé dans la même
                      // écriture (contrainte « lien créneau → intervention »
                      // de Refonte 2.0)
                      await tx.creneau.updateMany({
                          where: { id: { in: ids } },
                          data: { statut: 'Libre', intervention_id: null },
                      }),
                ids.length,
            );
        }
    }
}
