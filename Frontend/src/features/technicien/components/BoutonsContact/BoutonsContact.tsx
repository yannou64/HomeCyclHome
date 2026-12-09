import type { FicheInterventionTechnicien } from '../../types/technicienIntervention.types';
import { lienAppel, lienItineraire, lienMail } from '../../utils/liensContact';
import styles from './BoutonsContact.module.scss';

interface BoutonsContactProps {
    client: FicheInterventionTechnicien['client'];
    adresse: FicheInterventionTechnicien['adresse'];
}

/**
 * Appeler, Mail, Itinéraire (RG11, CA08) : de vrais liens <a>, pas des
 * boutons JavaScript. C'est le téléphone qui ouvre l'application associée.
 */
export function BoutonsContact({ client, adresse }: BoutonsContactProps) {
    return (
        <div className={styles.boutons}>
            <a className={styles.bouton} href={lienAppel(client.telephone)}>
                Appeler
            </a>
            <a className={styles.bouton} href={lienMail(client.email)}>
                Mail
            </a>
            <a
                className={styles.bouton}
                href={lienItineraire(adresse, navigator.userAgent)}
                // Sur ordinateur, Google Maps s'ouvre dans un nouvel onglet
                target="_blank"
                rel="noopener noreferrer"
            >
                Itinéraire
            </a>
        </div>
    );
}
