/**
 * Saisie du montant encaissé au clavier du téléphone (« (Technicien)
 * Déclarer une intervention réalisée 2.0 », RG4) : la virgule vaut
 * séparateur, deux décimales au plus.
 *
 * Le champ est un texte (`inputMode="decimal"`) et non un `type="number"` :
 * celui-ci refuse la virgule sur certains téléphones et laisse passer
 * « 1e3 ». Ces fonctions ne font que de la mise en forme : les règles
 * (obligatoire, jamais négatif) restent contrôlées par le serveur, qui
 * renvoie le message précis.
 */

// Ce qu'on peut être en train de taper : des chiffres, puis au plus un
// séparateur (virgule ou point) suivi d'au plus deux chiffres. Le vide est
// permis (champ effacé). Pas de signe moins : le clavier décimal n'en a pas.
const MONTANT_EN_COURS = /^\d*([.,]\d{0,2})?$/;

/** Vrai si le texte peut être accepté pendant la frappe. */
export function estMontantEnCours(texte: string): boolean {
    return MONTANT_EN_COURS.test(texte);
}

/**
 * Le nombre à envoyer au serveur, ou undefined si le champ est vide : le
 * serveur répond alors « Le montant encaissé est obligatoire. » (CA11).
 * « 59 », « 59, » et « 59,5 » donnent 59, 59 et 59.5.
 */
export function montantVersNombre(texte: string): number | undefined {
    if (texte.trim() === '' || texte === ',' || texte === '.') {
        return undefined;
    }
    return Number(texte.replace(',', '.'));
}

/**
 * Le prix figé, écrit comme le technicien le taperait, pour préremplir le
 * champ (RG3) : « 59 » pour 59, « 59,50 » pour 59.5.
 */
export function montantPourSaisie(prix: number): string {
    return Number.isInteger(prix)
        ? String(prix)
        : prix.toFixed(2).replace('.', ',');
}
