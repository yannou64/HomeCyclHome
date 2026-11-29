/**
 * Libération du bloc d'une intervention annulée — règle pure, partagée par
 * l'annulation du client et, plus tard, par l'annulation de l'admin. Règle :
 * RG7 de « (Client) Suivre et annuler ses interventions 2.0 », précisée par
 * l'écart du 29/11/2026 (déplacement partagé).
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
 * Les créneaux à rendre Libres quand l'intervention est annulée : ses
 * créneaux d'intervention, et chacun de ses deux déplacements **sauf** s'il
 * est partagé. Un déplacement est partagé quand le créneau contigu, de
 * l'autre côté, est réservé par une **autre** intervention (RG10 de
 * « Réserver » : la voisine a réutilisé ce déplacement).
 *
 * `creneaux` : les créneaux du technicien autour du bloc (au moins deux
 * créneaux de chaque côté). Aucun créneau réservé → rien à libérer (une
 * intervention En conflit dont le planning a été libéré).
 */
export function creneauxALiberer(
    creneaux: CreneauAutourDuBloc[],
    interventionId: string,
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
            auDela.interventionId !== interventionId;
        if (!partage) aLiberer.push(deplacement.id);
    }
    return aLiberer;
}
