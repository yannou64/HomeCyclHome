import { randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../src/shared/prisma/prisma.service';
import type { UserRole } from '../../src/shared/types/user-role';
import type {
    CouleurZone,
    StatutCreneau,
    StatutIntervention,
} from '../../src/generated/prisma/enums';
import {
    instantDuJour,
    type JourCalendaire,
} from '../../src/shared/domain/jour-travail';

export const MOT_DE_PASSE_DE_TEST = 'MotDePasse123!';

export type UtilisateurDeTest = {
    id: string;
    email: string;
    motDePasse: string;
    role: UserRole;
};

/** Options de creerUtilisateur : identité choisie pour un test de recherche. */
export type OptionsUtilisateur = {
    nom?: string; // 'Test' par défaut
    prenom?: string; // le rôle par défaut
    email?: string; // unique par défaut (le rôle et un UUID)
    telephone?: string; // '0600000000' par défaut
};

/**
 * Crée un utilisateur actif directement en base, prêt à se connecter.
 * L'email est unique à chaque appel : plusieurs utilisateurs peuvent coexister
 * dans un même test.
 */
export async function creerUtilisateur(
    prisma: PrismaService,
    role: UserRole = 'client',
    options: OptionsUtilisateur = {},
): Promise<UtilisateurDeTest> {
    const email = options.email ?? `${role}-${randomUUID()}@homecyclhome.test`;
    // Coût 4 (le minimum) : un hash rapide suffit pour un test
    const password_hash = await bcrypt.hash(MOT_DE_PASSE_DE_TEST, 4);
    const utilisateur = await prisma.utilisateur.create({
        data: {
            nom: options.nom ?? 'Test',
            prenom: options.prenom ?? role,
            email,
            telephone: options.telephone ?? '0600000000',
            role,
            password_hash,
            is_actif: true,
        },
    });
    return {
        id: utilisateur.id,
        email,
        motDePasse: MOT_DE_PASSE_DE_TEST,
        role,
    };
}

/**
 * Crée un cycle (avec sa marque et son type) appartenant à l'utilisateur donné.
 */
export async function creerCycle(
    prisma: PrismaService,
    utilisateurId: string,
): Promise<{ id: string }> {
    const suffixe = randomUUID();
    const marque = await prisma.marque.create({
        data: { libelle: `Marque ${suffixe}` },
    });
    const type = await prisma.typeCycle.create({
        data: { libelle: `Type ${suffixe}` },
    });
    return prisma.cycle.create({
        data: {
            libelle: 'Vélo de test',
            utilisateur_id: utilisateurId,
            marque_id: marque.id,
            type_cycle_id: type.id,
        },
        select: { id: true },
    });
}

/**
 * Crée une adresse et la relie à l'utilisateur par la table de liaison
 * PeutSeSituer (une adresse est partagée : elle n'appartient pas à un seul
 * utilisateur, c'est le lien qui lui appartient).
 * Renvoie l'id de l'adresse et celui du lien.
 */
export async function creerAdresseDe(
    prisma: PrismaService,
    utilisateurId: string,
): Promise<{ adresseId: string; lienId: string }> {
    const adresse = await prisma.adresse.create({
        data: {
            rue: 'Rue de test',
            code_postal: '69003',
            ville: 'Lyon',
            latitude: 45.7578,
            longitude: 4.8487,
            google_place_id: `test-${randomUUID()}`,
        },
    });
    const lien = await prisma.peutSeSituer.create({
        data: {
            utilisateur_id: utilisateurId,
            adresse_id: adresse.id,
            adresse_principal: true,
        },
    });
    return { adresseId: adresse.id, lienId: lien.id };
}

/** Options de creerIntervention : tout est facultatif. */
export type OptionsIntervention = {
    statut?: StatutIntervention; // Planifiee par défaut
    clientId?: string; // un client existant ; sinon un nouveau est créé
    technicienId?: string; // un technicien existant ; sinon un nouveau est créé
    datePrevue?: Date; // 01/06/2026 8h30 (Paris) par défaut
    dureeMinutes?: number; // 60 par défaut (forfait et durée figée)
    commentaireClient?: string; // aucun par défaut
    commentaireTechnicien?: string; // commentaire partagé ; aucun par défaut
    dateCloture?: Date; // renseignée = clôturée ; aucune par défaut
    prix?: number; // prix figé à la réservation ; 59 par défaut
};

/**
 * Crée une intervention minimale, avec tout ce qu'elle exige :
 * client, technicien, cycle (marque, type), adresse liée au client, forfait et
 * prix actif. Renvoie son id et ceux de ses dépendances, pour préparer et vérifier.
 */
export async function creerIntervention(
    prisma: PrismaService,
    options: OptionsIntervention = {},
): Promise<{
    id: string;
    clientId: string;
    technicienId: string;
    cycleId: string;
    adresseId: string;
    forfaitId: string;
}> {
    const suffixe = randomUUID();
    const clientId =
        options.clientId ?? (await creerUtilisateur(prisma, 'client')).id;
    const technicienId =
        options.technicienId ??
        (await creerUtilisateur(prisma, 'technicien')).id;
    const cycle = await creerCycle(prisma, clientId);
    const { adresseId } = await creerAdresseDe(prisma, clientId);
    const forfait = await prisma.forfait.create({
        data: {
            nom: `Forfait ${suffixe}`,
            duree_minutes: options.dureeMinutes ?? 60,
            historique_prix: {
                create: { montant: options.prix ?? 59, date_debut: new Date() },
            },
        },
        include: { historique_prix: true },
    });
    const intervention = await prisma.intervention.create({
        data: {
            client_id: clientId,
            technicien_id: technicienId,
            cycle_id: cycle.id,
            adresse_id: adresseId,
            historique_prix_forfait_id: forfait.historique_prix[0].id,
            duree_minutes_snapshot: options.dureeMinutes ?? 60,
            date_prevue:
                options.datePrevue ?? new Date('2026-06-01T07:30:00.000Z'),
            statut: options.statut ?? 'Planifiee',
            commentaire_client: options.commentaireClient,
            commentaire_technicien: options.commentaireTechnicien,
            date_cloture: options.dateCloture,
        },
    });
    return {
        id: intervention.id,
        clientId,
        technicienId,
        cycleId: cycle.id,
        adresseId,
        forfaitId: forfait.id,
    };
}

/**
 * Joint une photo à une intervention, directement en base (aucun dépôt S3).
 * `contexte` : qui l'a jointe, le client (défaut) ou le technicien.
 */
export async function creerPhoto(
    prisma: PrismaService,
    interventionId: string,
    contexte: 'client' | 'technicien' = 'client',
): Promise<{ id: string; url: string }> {
    const cle = `interventions/${interventionId}/${randomUUID()}.jpg`;
    const photo = await prisma.photo.create({
        data: {
            intervention_id: interventionId,
            url_s3: `https://s3.test/${cle}`,
            cle_s3: cle,
            contexte,
        },
        select: { id: true, url_s3: true },
    });
    return { id: photo.id, url: photo.url_s3 };
}

/** Options de creerPaiement : tout est facultatif. */
export type OptionsPaiement = {
    montant?: number; // 59 par défaut (le prix figé de creerIntervention)
    date?: Date; // date d'encaissement ; maintenant par défaut
    mode?: string; // 'Carte bancaire' par défaut
};

/**
 * Déclare le paiement d'une intervention (un seul par intervention : contrainte
 * d'unicité sur Paiements). Renvoie son id.
 */
export async function creerPaiement(
    prisma: PrismaService,
    interventionId: string,
    options: OptionsPaiement = {},
): Promise<{ id: string }> {
    return prisma.paiement.create({
        data: {
            intervention_id: interventionId,
            montant_total: options.montant ?? 59,
            date_paiement: options.date ?? new Date(),
            mode_paiement: options.mode ?? 'Carte bancaire',
        },
        select: { id: true },
    });
}

/** Options de creerForfait : tout est facultatif. */
export type OptionsForfait = {
    dureeMinutes?: number; // 60 par défaut
    isActif?: boolean; // actif par défaut
    prix?: number | null; // 59 par défaut, actif depuis hier ; null = sans prix
};

/**
 * Crée un forfait au nom unique, avec un prix actif par défaut (commencé la
 * veille, sans fin). Renvoie son id et celui de son prix (null sans prix).
 */
export async function creerForfait(
    prisma: PrismaService,
    options: OptionsForfait = {},
): Promise<{ id: string; prixId: string | null }> {
    const prix = options.prix === undefined ? 59 : options.prix;
    const forfait = await prisma.forfait.create({
        data: {
            nom: `Forfait ${randomUUID()}`,
            duree_minutes: options.dureeMinutes ?? 60,
            is_actif: options.isActif ?? true,
            historique_prix:
                prix === null
                    ? undefined
                    : {
                          create: {
                              montant: prix,
                              date_debut: new Date(
                                  Date.now() - 24 * 60 * 60 * 1000,
                              ),
                          },
                      },
        },
        select: { id: true, historique_prix: { select: { id: true } } },
    });
    return { id: forfait.id, prixId: forfait.historique_prix[0]?.id ?? null };
}

/** Options de creerZone : tout est facultatif. */
export type OptionsZone = {
    couleur?: CouleurZone; // Rouge (défaut du schéma) si absente
    isActive?: boolean; // active par défaut
};

/**
 * Crée une zone avec un tracé de 3 points (le minimum d'un polygone).
 * Son nom est unique à chaque appel. Renvoie son id.
 */
export async function creerZone(
    prisma: PrismaService,
    options: OptionsZone = {},
): Promise<{ id: string }> {
    return prisma.zone.create({
        data: {
            nom_zone: `Zone ${randomUUID()}`,
            couleur: options.couleur,
            is_active: options.isActive ?? true,
            points: {
                create: [
                    { latitude: 45.76, longitude: 4.83, ordre: 0 },
                    { latitude: 45.77, longitude: 4.85, ordre: 1 },
                    { latitude: 45.75, longitude: 4.86, ordre: 2 },
                ],
            },
        },
        select: { id: true },
    });
}

/** Données d'un créneau de test. */
export type OptionsCreneau = {
    technicienId: string;
    zoneId: string;
    dateDebut?: Date; // un horaire fixe par défaut
    statut?: StatutCreneau; // Libre par défaut
    interventionId?: string; // pour un créneau « Intervention réservée »
};

/** Crée un créneau de 30 minutes. Renvoie son id. */
export async function creerCreneau(
    prisma: PrismaService,
    options: OptionsCreneau,
): Promise<{ id: string }> {
    return prisma.creneau.create({
        data: {
            technicien_id: options.technicienId,
            zone_id: options.zoneId,
            date_debut:
                options.dateDebut ?? new Date('2026-06-01T07:30:00.000Z'),
            statut: options.statut ?? 'Libre',
            intervention_id: options.interventionId,
        },
        select: { id: true },
    });
}

/**
 * Crée le bloc réservé d'une intervention, un jour de Paris : un créneau
 * « Déplacement », `nbReserves` créneaux « Intervention réservée » liés à
 * l'intervention, puis un « Déplacement », contigus à partir de `debut`
 * (minutes d'horloge à Paris : 480 = 8h00). Renvoie les ids, dans l'ordre.
 */
export async function creerBlocReserve(
    prisma: PrismaService,
    options: {
        technicienId: string;
        zoneId: string;
        interventionId: string;
        jour: JourCalendaire;
        debut: number;
        nbReserves?: number; // 2 par défaut (une heure d'intervention)
        // Vrai : le déplacement aller n'est pas créé, parce qu'il est celui
        // du bloc précédent, qui finit à `debut + 30` (déplacement partagé,
        // RG10 de « Réserver »). Les ids renvoyés commencent alors au premier
        // créneau réservé.
        deplacementAllerPartage?: boolean;
    },
): Promise<string[]> {
    const nb = options.nbReserves ?? 2;
    // Déplacement, réservés…, déplacement : nb + 2 créneaux de 30 minutes
    const statuts: StatutCreneau[] = [
        'Deplacement',
        ...Array<StatutCreneau>(nb).fill('InterventionReservee'),
        'Deplacement',
    ];
    const ids: string[] = [];
    for (const [i, statut] of statuts.entries()) {
        if (i === 0 && options.deplacementAllerPartage) continue;
        const creneau = await creerCreneau(prisma, {
            technicienId: options.technicienId,
            zoneId: options.zoneId,
            dateDebut: instantDuJour(options.jour, options.debut + i * 30),
            statut,
            // Seul un créneau réservé porte le lien vers l'intervention
            interventionId:
                statut === 'InterventionReservee'
                    ? options.interventionId
                    : undefined,
        });
        ids.push(creneau.id);
    }
    return ids;
}

/** Affecte un technicien à une zone (prérequis d'un modèle, RG5). */
export async function creerAffectation(
    prisma: PrismaService,
    technicienId: string,
    zoneId: string,
): Promise<void> {
    await prisma.technicienZone.create({
        data: { technicien_id: technicienId, zone_id: zoneId },
    });
}

/**
 * Crée un modèle de planification directement en base. Par défaut : lundi,
 * un bloc 8h00–12h00 (480–720 minutes depuis minuit). Renvoie son id.
 */
export async function creerModele(
    prisma: PrismaService,
    options: {
        technicienId: string;
        zoneId: string;
        intitule: string;
        // Noms de colonnes booléennes : 'lundi', 'mardi'…
        jours?: (
            | 'lundi'
            | 'mardi'
            | 'mercredi'
            | 'jeudi'
            | 'vendredi'
            | 'samedi'
            | 'dimanche'
        )[];
        blocs?: { debut: number; fin: number }[];
    },
): Promise<{ id: string }> {
    const jours = options.jours ?? ['lundi'];
    return prisma.modelePlanification.create({
        data: {
            intitule: options.intitule,
            technicien_id: options.technicienId,
            zone_id: options.zoneId,
            // ['lundi', 'mardi'] → { lundi: true, mardi: true }
            ...Object.fromEntries(jours.map((j) => [j, true])),
            blocs: { create: options.blocs ?? [{ debut: 480, fin: 720 }] },
        },
        select: { id: true },
    });
}
