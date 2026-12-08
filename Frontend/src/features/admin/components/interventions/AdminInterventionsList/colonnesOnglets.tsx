import type { ReactNode } from 'react';
import type {
    AdminInterventionListItem,
    OngletInterventions,
} from '../../../types/adminIntervention.types';
import {
    libelleStatut,
    statutAffiche,
} from '../../../utils/interventionStatut';
import styles from './AdminInterventionsList.module.scss';

// Une colonne : son titre et ce qu'elle affiche pour une ligne
type Colonne = {
    titre: string;
    cellule: (i: AdminInterventionListItem) => ReactNode;
};

// Affichage seulement : les dates sont montrées à l'heure de Paris, quel que
// soit le fuseau du navigateur de l'admin
const FUSEAU = 'Europe/Paris';

function dateHeure(iso: string): string {
    const d = new Date(iso);
    const jour = d.toLocaleDateString('fr-FR', {
        timeZone: FUSEAU,
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
    const heure = d.toLocaleTimeString('fr-FR', {
        timeZone: FUSEAU,
        hour: '2-digit',
        minute: '2-digit',
    });
    return `${jour} — ${heure}`;
}

const euros = new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
});

// Colonnes réutilisées par plusieurs onglets
const DATE: Colonne = { titre: 'Date', cellule: (i) => dateHeure(i.dateDebut) };
const NOM: Colonne = {
    titre: 'Client',
    cellule: (i) => `${i.client.prenom} ${i.client.nom}`,
};
const ADRESSE: Colonne = {
    titre: 'Adresse',
    cellule: ({ adresse: a }) =>
        `${a.numero ? `${a.numero} ` : ''}${a.rue}, ${a.codePostal} ${a.ville}`,
};
const PRESTATION: Colonne = {
    titre: 'Prestation',
    cellule: (i) => i.forfaitNom,
};
const TECHNICIEN: Colonne = {
    titre: 'Technicien',
    cellule: (i) => `${i.technicien.prenom} ${i.technicien.nom}`,
};
const TELEPHONE: Colonne = {
    titre: 'Téléphone',
    cellule: (i) => i.client.telephone,
};
// « — » quand l'intervention n'a plus de créneau (écart du 07/12/2026)
const ZONE: Colonne = { titre: 'Zone', cellule: (i) => i.zone?.nom ?? '—' };
const MONTANT: Colonne = {
    titre: 'Montant encaissé',
    cellule: (i) =>
        i.paiement ? euros.format(i.paiement.montantEncaisse) : '—',
};
const DATE_ENCAISSEMENT: Colonne = {
    titre: "Date d'encaissement",
    cellule: (i) =>
        i.paiement
            ? new Date(i.paiement.dateEncaissement).toLocaleDateString(
                  'fr-FR',
                  { timeZone: FUSEAU },
              )
            : '—',
};
// Statut coloré comme les onglets (RG6) : la classe porte le statut affiché
const STATUT: Colonne = {
    titre: 'Statut',
    cellule: (i) => {
        const s = statutAffiche(i);
        return (
            <span className={`${styles.badge} ${styles[`badge${s}`]}`}>
                {libelleStatut(s)}
            </span>
        );
    },
};

/** Les colonnes de chaque onglet (RG4). */
export const COLONNES_ONGLETS: Record<OngletInterventions, Colonne[]> = {
    conflits: [DATE, NOM, PRESTATION, TECHNICIEN, TELEPHONE, ZONE],
    planifies: [DATE, NOM, ADRESSE, PRESTATION, TECHNICIEN],
    'a-cloturer': [
        DATE,
        NOM,
        PRESTATION,
        TECHNICIEN,
        MONTANT,
        DATE_ENCAISSEMENT,
    ],
    toutes: [DATE, NOM, ADRESSE, PRESTATION, TECHNICIEN, STATUT],
};
