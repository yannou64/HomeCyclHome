import type {
    AdresseClientCreation,
    ClientCreation,
    CycleClientCreation,
    DemandeVerifiee,
    DonneesClientCreation,
    ForfaitCreation,
} from '../types/creationIntervention.types';

// Libellés de la création d'une intervention pour un client : les mêmes dans
// les listes du formulaire et dans le récapitulatif de la confirmation.

// « Maison — 12 Rue de la République, 69002 Lyon »
export const libelleAdresse = (a: AdresseClientCreation) =>
    `${a.titre ? `${a.titre} — ` : ''}${a.numero ? `${a.numero} ` : ''}${a.rue}, ${a.codePostal} ${a.ville}`;

// « Mon VTT (Marque Type) »
export const libelleCycle = (c: CycleClientCreation) =>
    `${c.libelle} (${c.marque} ${c.type})`;

/** Les libellés d'une demande, lus dans les listes que l'admin a vues. */
export function libellesDemande(
    client: ClientCreation,
    donnees: DonneesClientCreation | null,
    forfaits: ForfaitCreation[],
    ids: { adresseId: string; cycleId: string; forfaitId: string },
): DemandeVerifiee['libelles'] {
    const adresse = donnees?.adresses.find((a) => a.id === ids.adresseId);
    const cycle = donnees?.cycles.find((c) => c.id === ids.cycleId);
    const forfait = forfaits.find((f) => f.id === ids.forfaitId);
    return {
        client: `${client.prenom} ${client.nom}`,
        adresse: adresse ? libelleAdresse(adresse) : '',
        cycle: cycle ? libelleCycle(cycle) : '',
        forfait: forfait?.nom ?? '',
    };
}
