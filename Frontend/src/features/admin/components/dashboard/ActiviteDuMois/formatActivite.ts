/*
 * Mise en forme du bloc de l'activité du mois (ActiviteDuMois), en
 * fonctions pures : le montant en euros et le titre du thème.
 */

// Montant en euros, à la française : « 1 234,50 € »
export const enEuros = (montant: number) =>
    montant.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

/**
 * « Activité de décembre 2026 », à partir du premier jour du mois renvoyé
 * par l'API ; « Activité du mois » tant qu'il manque. Élision devant une
 * voyelle : « Activité d'avril », « d'août », « d'octobre ».
 */
export function titreDuMois(du: string | undefined): string {
    if (!du) return 'Activité du mois';
    // Midi UTC, lu en UTC : le jour ne peut pas glisser d'un fuseau à l'autre
    const mois = new Date(`${du}T12:00:00Z`).toLocaleDateString('fr-FR', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    });
    return /^[aeiou]/.test(mois) ? `Activité d'${mois}` : `Activité de ${mois}`;
}
