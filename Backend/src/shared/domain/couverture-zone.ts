/**
 * Couverture d'une adresse par une zone (ray casting) — règle pure partagée
 * par la vérification de couverture du tunnel (module zones) et par la
 * confirmation de la réservation, qui déduit la zone de l'adresse au lieu de
 * la croire sur parole (RG2, écart du 26/11/2026).
 *
 * Fonctions pures : aucun accès à la base, aucun import Nest ni Prisma.
 */

export type PointGps = { latitude: number; longitude: number };

/**
 * Ray casting (théorème de Jordan) : on lance un rayon vers l'est depuis le
 * point et on compte les arêtes du polygone qu'il traverse. Un nombre impair
 * d'intersections → le point est à l'intérieur.
 * Latitude = axe Y, longitude = axe X.
 */
export function pointDansPolygone(
    point: PointGps,
    polygone: PointGps[],
): boolean {
    const { latitude: lat, longitude: lng } = point;
    let dedans = false;
    const n = polygone.length;

    for (let i = 0, j = n - 1; i < n; j = i++) {
        const latI = polygone[i].latitude;
        const lngI = polygone[i].longitude;
        const latJ = polygone[j].latitude;
        const lngJ = polygone[j].longitude;

        // L'arête (i, j) traverse-t-elle la latitude du point ?
        const traverse = latI > lat !== latJ > lat;
        // Si oui, l'intersection est-elle à l'est (droite) du point ?
        const lngIntersection =
            ((lngJ - lngI) * (lat - latI)) / (latJ - latI) + lngI;

        if (traverse && lng < lngIntersection) dedans = !dedans;
    }

    return dedans;
}

/** La première zone qui contient le point, ou null si aucune. */
export function zoneContenant<Z extends { points: PointGps[] }>(
    zones: Z[],
    point: PointGps,
): Z | null {
    return zones.find((z) => pointDansPolygone(point, z.points)) ?? null;
}
