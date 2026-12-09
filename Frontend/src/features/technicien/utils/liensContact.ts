// Liens des boutons Appeler, Mail et Itinéraire de la fiche (RG11). Un lien
// avec un schéma (tel:, mailto:, geo:) est confié par le navigateur au
// téléphone, qui ouvre l'application associée.
import type { FicheInterventionTechnicien } from '../types/technicienIntervention.types';

type Adresse = FicheInterventionTechnicien['adresse'];

/** Appel vers le téléphone du client (espaces retirés : « 06 10 » → « 0610 ») */
export function lienAppel(telephone: string): string {
    return `tel:${telephone.replace(/\s/g, '')}`;
}

/** Nouveau message vers l'e-mail du client */
export function lienMail(email: string): string {
    return `mailto:${email}`;
}

/** « 3 rue Garibaldi, 69003 Lyon » */
export function adresseEnLigne(a: Adresse): string {
    return `${a.numero ? `${a.numero} ` : ''}${a.rue}, ${a.codePostal} ${a.ville}`;
}

/**
 * Itinéraire vers l'adresse, dans l'application de cartes par défaut.
 * Aucun lien unique ne le fait sur tous les téléphones :
 * - iPhone : maps.apple.com, qu'iOS ouvre dans Plans (l'application par défaut) ;
 * - Android : le schéma geo:, qu'Android confie à l'application de cartes
 *   choisie par l'utilisateur ;
 * - ordinateur : Google Maps dans le navigateur (repli).
 * Les coordonnées guident ; l'adresse en clair sert d'étiquette.
 */
export function lienItineraire(a: Adresse, userAgent: string): string {
    const coordonnees = `${a.latitude},${a.longitude}`;
    const libelle = encodeURIComponent(adresseEnLigne(a));
    if (/iPhone|iPad|iPod/i.test(userAgent)) {
        return `https://maps.apple.com/?daddr=${coordonnees}&q=${libelle}`;
    }
    if (/Android/i.test(userAgent)) {
        return `geo:${coordonnees}?q=${coordonnees}(${libelle})`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${coordonnees}`;
}
