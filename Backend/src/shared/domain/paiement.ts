/**
 * Modes de paiement — énumération fixée dans le code, sans table ni
 * administration (Refonte 2.0, « Énumérations », décision du 10/11/2026).
 * `Paiements.mode_paiement` est une colonne de texte validée contre cette
 * liste. Partagée par l'admin (« Modifier le statut ») et par la
 * déclaration du technicien (« (Technicien) Déclarer une intervention
 * réalisée 2.0 »).
 */
export const MODES_PAIEMENT = [
    'Espèces',
    'Carte bancaire',
    'Chèque',
    'Virement',
] as const;

export type ModePaiement = (typeof MODES_PAIEMENT)[number];
