/**
 * Tableau des transitions de statut d'une intervention par l'admin — règle
 * pure, lue à trois endroits : les statuts proposés par l'écran, les refus du
 * serveur, et l'action « Modifier le statut » de la fiche. Règles : RG2, RG3,
 * RG4, RG6 de « (Admin) Modifier le statut d'une intervention 2.0 ».
 *
 * Une seule fonction décide (`refusTransition`) ; `statutsPermis` en découle :
 * les statuts que rien ne refuse. L'écran et le serveur ne peuvent donc pas
 * diverger.
 *
 * Fonctions pures : aucun accès à la base, aucun import Nest ni Prisma ;
 * l'instant présent est passé en paramètre (testable sans horloge système).
 */

// Mêmes valeurs que l'énumération Prisma, redéclarées ici pour garder le
// domaine indépendant de Prisma (comme StatutCreneau dans blocs.ts)
export type StatutIntervention =
    'Planifiee' | 'Realisee' | 'Annulee' | 'EnConflit';

const STATUTS: StatutIntervention[] = [
    'Planifiee',
    'Realisee',
    'Annulee',
    'EnConflit',
];

// Libellés des statuts, tels qu'ils s'écrivent dans la trace du commentaire
// partagé (RG10) et à l'écran
const LIBELLES: Record<StatutIntervention, string> = {
    Planifiee: 'Planifiée',
    Realisee: 'Réalisée',
    Annulee: 'Annulée',
    EnConflit: 'En conflit',
};

/**
 * Texte de la trace d'une transition (RG10) : « Statut modifié de Planifiée
 * vers En conflit. », suivi du motif s'il y en a un. L'horodatage et
 * l'auteur sont ajoutés par entreeCommentaire.
 */
export function texteTransition(
    de: StatutIntervention,
    vers: StatutIntervention,
    motif?: string,
): string {
    const transition = `Statut modifié de ${LIBELLES[de]} vers ${LIBELLES[vers]}.`;
    return motif ? `${transition} Motif : ${motif}` : transition;
}

/** Ce que la règle lit d'une intervention. */
export type EtatIntervention = {
    statut: StatutIntervention;
    aDesCreneaux: boolean; // au moins un créneau la référence encore
    cloturee: boolean; // date de clôture renseignée
    datePrevue: Date; // heure de début
};

/** Raison d'un refus : un message pour l'admin, un code pour l'écran. */
export type RefusTransition = {
    message: string;
    code:
        | 'ETAT_FINAL'
        | 'CLOTUREE'
        | 'SANS_CRENEAU'
        | 'DEBUT_NON_PASSE'
        | 'TRANSITION_INTERDITE';
};

// RG2 : le tableau des transitions permises, hors conditions (créneaux,
// clôture, heure de début), traitées par refusTransition
const TABLEAU: Record<StatutIntervention, StatutIntervention[]> = {
    Planifiee: ['Annulee', 'Realisee', 'EnConflit'],
    EnConflit: ['Annulee', 'Realisee', 'Planifiee'],
    Realisee: ['EnConflit'],
    Annulee: [], // état final (RG3)
};

/**
 * Pourquoi la transition `etat.statut → vers` est refusée, ou null si elle
 * est permise. L'ordre des contrôles donne le message le plus utile : d'abord
 * les états bloqués (RG3), puis le tableau (RG4), puis l'heure (RG6).
 */
export function refusTransition(
    etat: EtatIntervention,
    vers: StatutIntervention,
    maintenant: Date,
): RefusTransition | null {
    // RG3 : Annulée est un état final
    if (etat.statut === 'Annulee') {
        return {
            message: 'Une intervention annulée ne change plus de statut.',
            code: 'ETAT_FINAL',
        };
    }
    // RG3 : une Réalisée clôturée ne sort pas tant que la clôture est cochée
    if (etat.statut === 'Realisee' && etat.cloturee) {
        return {
            message:
                'Cette intervention est clôturée : il faut d’abord décocher la clôture pour changer son statut.',
            code: 'CLOTUREE',
        };
    }
    // RG4 : le statut actuel n'est pas une transition ; le reste suit RG2
    if (!TABLEAU[etat.statut].includes(vers)) {
        return {
            message: 'Ce changement de statut n’est pas permis.',
            code: 'TRANSITION_INTERDITE',
        };
    }
    // RG3 : sans créneau, elle ne s'inscrit plus au planning
    if (
        etat.statut === 'EnConflit' &&
        !etat.aDesCreneaux &&
        (vers === 'Planifiee' || vers === 'Realisee')
    ) {
        return {
            message:
                'Cette intervention n’a plus de créneau : créez une nouvelle intervention pour le client.',
            code: 'SANS_CRENEAU',
        };
    }
    // RG6 : pas Réalisée avant l'heure de début. Le début est passé dès que
    // début ≤ maintenant (écart du 08/12/2026) : on compare des instants.
    if (
        vers === 'Realisee' &&
        etat.datePrevue.getTime() > maintenant.getTime()
    ) {
        return {
            message:
                'Cette intervention n’a pas encore commencé : elle ne peut pas être déclarée réalisée.',
            code: 'DEBUT_NON_PASSE',
        };
    }
    return null;
}

/** Ce qu'une transition exige de l'admin (écart du 08/12/2026, E1). */
export type ExigencesTransition = {
    motifObligatoire: boolean;
    paiementRequis: boolean;
};

/**
 * Exigences d'une transition : un motif pour Annulée (RG7) et pour Planifiée
 * vers En conflit (RG9), facultatif sinon ; un paiement pour Réalisée (RG5).
 * Lue par l'écran pour afficher les bons champs, et par le serveur pour
 * refuser une demande incomplète : une seule définition.
 */
export function exigencesTransition(
    de: StatutIntervention,
    vers: StatutIntervention,
): ExigencesTransition {
    return {
        motifObligatoire:
            vers === 'Annulee' || (de === 'Planifiee' && vers === 'EnConflit'),
        paiementRequis: vers === 'Realisee',
    };
}

/**
 * Les statuts proposés à l'admin (RG4) : ceux que `refusTransition` ne
 * refuse pas. Le statut actuel n'y figure jamais, puisque le tableau ne le
 * contient pas.
 */
export function statutsPermis(
    etat: EtatIntervention,
    maintenant: Date,
): StatutIntervention[] {
    return STATUTS.filter(
        (vers) => refusTransition(etat, vers, maintenant) === null,
    );
}
