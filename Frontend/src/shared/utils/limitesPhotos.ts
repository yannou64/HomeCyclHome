// Limites des photos jointes par le client, les mêmes que celles de la route
// photos du backend (RG10 de « (Client) Suivre et annuler ses interventions
// 2.0 », RG21 de « Réserver »). Vérifiées à l'écran avant l'envoi, pour un
// message immédiat ; le serveur les vérifie de toute façon.

export const MAX_PHOTOS = 5; // par intervention, en cumul
export const FORMATS_PHOTOS = ['image/jpeg', 'image/png', 'image/webp'];
export const TAILLE_MAX_PHOTO = 30 * 1024 * 1024; // 30 Mo par photo

/**
 * Message de refus d'un envoi, ou null s'il respecte les limites. `reste` :
 * le nombre de photos que l'intervention peut encore recevoir.
 */
export function refusPhotos(fichiers: File[], reste: number): string | null {
    if (fichiers.length > reste) {
        return `Vous pouvez encore ajouter ${reste} photo${reste > 1 ? 's' : ''}.`;
    }
    if (fichiers.some((f) => !FORMATS_PHOTOS.includes(f.type))) {
        return 'Formats acceptés : JPEG, PNG ou WebP.';
    }
    if (fichiers.some((f) => f.size > TAILLE_MAX_PHOTO)) {
        return 'Chaque photo doit peser 30 Mo au plus.';
    }
    return null;
}
