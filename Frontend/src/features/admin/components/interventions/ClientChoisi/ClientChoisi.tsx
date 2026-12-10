import type { ClientCreation } from '../../../types/creationIntervention.types';
import styles from './ClientChoisi.module.scss';

interface ClientChoisiProps {
    client: ClientCreation;
    // Absent : le client n'est pas modifiable (prérempli depuis un conflit,
    // CA03)
    onChanger?: () => void;
}

/** Le client choisi, et « Changer de client » s'il reste modifiable. */
export function ClientChoisi({ client, onChanger }: ClientChoisiProps) {
    return (
        <div className={styles.client}>
            <div>
                <p className={styles.nom}>
                    {client.prenom} {client.nom}
                </p>
                <p className={styles.contact}>
                    {client.email} · {client.telephone}
                </p>
            </div>
            {onChanger && (
                <button
                    type="button"
                    className={styles.lien}
                    onClick={onChanger}
                >
                    Changer de client
                </button>
            )}
        </div>
    );
}
