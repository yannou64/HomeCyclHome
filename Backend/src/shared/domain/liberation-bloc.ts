/**
 * Libération du bloc d'une intervention — règle pure, partagée par
 * l'annulation du client, celle de l'admin et la libération du planning.
 * Règles : RG7 de « (Client) Suivre et annuler ses interventions 2.0 »,
 * précisée par l'écart du 29/11/2026 (déplacement partagé) ; RG9 et RG10 de
 * « (Admin) Libérer le planning d'un technicien 2.0 », précisées par les
 * écarts du 08/12/2026.
 *
 * Fonctions pures : aucun accès à la base, aucun import Nest ni Prisma.
 */
import type { StatutCreneau } from './blocs';

const DEMI_HEURE_MS = 30 * 60 * 1000;

/** Ce que la règle lit d'un créneau du technicien autour du bloc. */
export type CreneauAutourDuBloc = {
    id: string;
    dateDebut: Date;
    statut: StatutCreneau;
    interventionId: string | null;
};

/**
 * Ce qu'une libération du planning fait en même temps (« Libérer le planning
 * d'un technicien 2.0 ») : d'autres interventions perdent leurs créneaux, et
 * certains créneaux sont supprimés. Sans elle (annulation), rien de tout ça.
 */
export type ContexteLiberation = {
    // Interventions qui passent en conflit dans la même libération : elles
    // n'ont plus besoin d'un déplacement partagé (CA13 de l'US-02)
    liberees: ReadonlySet<string>;
    // Créneaux supprimés par la libération : ni à rendre Libres, ni la
    // preuve qu'une voisine a encore besoin du déplacement
    supprimes: ReadonlySet<string>;
};

/**
 * Les créneaux à rendre Libres quand l'intervention perd son bloc : ses
 * créneaux d'intervention, et chacun de ses deux déplacements **sauf** s'il
 * est partagé. Un déplacement est partagé quand le créneau contigu, de
 * l'autre côté, est réservé par une **autre** intervention encore valide
 * (RG10 de « Réserver » : la voisine a réutilisé ce déplacement ; écart du
 * 29/11/2026 : valide = elle garde ce créneau).
 *
 * `creneaux` : les créneaux du technicien autour du bloc (au moins deux
 * créneaux de chaque côté). Aucun créneau réservé → rien à libérer (une
 * intervention En conflit dont le planning a été libéré).
 *
 * `contexte` (libération du planning seulement) : une voisine libérée en
 * même temps, ou dont le créneau contigu est supprimé, ne retient plus le
 * déplacement ; les créneaux supprimés ne sont pas renvoyés.
 */
export function creneauxALiberer(
    creneaux: CreneauAutourDuBloc[],
    interventionId: string,
    contexte?: ContexteLiberation,
): string[] {
    const propres = creneaux
        .filter((c) => c.interventionId === interventionId)
        .sort((a, b) => a.dateDebut.getTime() - b.dateDebut.getTime());
    if (propres.length === 0) return [];

    // Accès par instant : le créneau qui commence à `t`, s'il existe
    const parInstant = new Map(creneaux.map((c) => [c.dateDebut.getTime(), c]));
    const a = (t: number) => parInstant.get(t);

    const premier = propres[0].dateDebut.getTime();
    const dernier = propres[propres.length - 1].dateDebut.getTime();

    const aLiberer = propres.map((c) => c.id);
    // Déplacement aller (juste avant) et retour (juste après)
    for (const [deplacement, auDela] of [
        [a(premier - DEMI_HEURE_MS), a(premier - 2 * DEMI_HEURE_MS)],
        [a(dernier + DEMI_HEURE_MS), a(dernier + 2 * DEMI_HEURE_MS)],
    ]) {
        if (deplacement?.statut !== 'Deplacement') continue;
        const partage =
            auDela?.statut === 'InterventionReservee' &&
            auDela.interventionId !== null &&
            auDela.interventionId !== interventionId &&
            // La voisine ne garde pas ce créneau : elle ne retient rien
            !contexte?.liberees.has(auDela.interventionId) &&
            !contexte?.supprimes.has(auDela.id);
        if (!partage) aLiberer.push(deplacement.id);
    }
    // Un créneau supprimé n'est pas à rendre Libre
    return contexte
        ? aLiberer.filter((id) => !contexte.supprimes.has(id))
        : aLiberer;
}

/**
 * Interventions touchées par une plage à libérer (RG9 de « Libérer le
 * planning d'un technicien 2.0 ») : celles dont au moins un créneau de bloc
 * est dans la plage.
 * - Un créneau réservé porte son intervention.
 * - Un déplacement n'en porte pas (« Données » de Refonte 2.0) : il
 *   appartient à l'intervention dont un créneau réservé lui est contigu ; un
 *   déplacement partagé touche les deux (écart du 08/12/2026).
 *
 * `creneaux` : ceux du technicien dans la plage, plus le créneau juste
 * avant et juste après (les voisins d'un déplacement du bord).
 * `dansLaPlage` : vrai pour un créneau de la plage elle-même.
 */
export function interventionsTouchees(
    creneaux: CreneauAutourDuBloc[],
    dansLaPlage: (c: CreneauAutourDuBloc) => boolean,
): string[] {
    const parInstant = new Map(creneaux.map((c) => [c.dateDebut.getTime(), c]));
    const touchees = new Set<string>();

    for (const c of creneaux.filter(dansLaPlage)) {
        if (c.interventionId !== null) touchees.add(c.interventionId);
        if (c.statut !== 'Deplacement') continue;
        // Les deux voisins d'un déplacement : un réservé est son bloc
        for (const voisin of [
            parInstant.get(c.dateDebut.getTime() - DEMI_HEURE_MS),
            parInstant.get(c.dateDebut.getTime() + DEMI_HEURE_MS),
        ]) {
            if (
                voisin?.statut === 'InterventionReservee' &&
                voisin.interventionId !== null
            ) {
                touchees.add(voisin.interventionId);
            }
        }
    }
    return [...touchees];
}
