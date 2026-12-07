import type { AdminInterventionDetail } from '../../../types/adminIntervention.types';
import styles from './FicheBlocClient.module.scss';

interface FicheBlocClientProps {
    fiche: AdminInterventionDetail;
}

/**
 * Bloc client de la fiche (RG10, CA02) : nom, téléphone, e-mail, forfait,
 * cycle (marque et type), commentaire et photos du client.
 */
export function FicheBlocClient({ fiche }: FicheBlocClientProps) {
    const { client, cycle } = fiche;

    return (
        <section className={styles.bloc} aria-labelledby="fiche-client">
            <h3 id="fiche-client" className={styles.titre}>
                Client
            </h3>
            <dl className={styles.champs}>
                <dt>Nom</dt>
                <dd>
                    {client.prenom} {client.nom}
                </dd>
                <dt>Téléphone</dt>
                <dd>
                    <a href={`tel:${client.telephone}`}>{client.telephone}</a>
                </dd>
                <dt>E-mail</dt>
                <dd>
                    <a href={`mailto:${client.email}`}>{client.email}</a>
                </dd>
                <dt>Forfait</dt>
                <dd>{fiche.forfaitNom}</dd>
                <dt>Cycle</dt>
                <dd>
                    {cycle.marque} · {cycle.type}
                    <span className={styles.secondaire}>
                        {' '}
                        ({cycle.libelle})
                    </span>
                </dd>
                <dt>Commentaire</dt>
                <dd>{fiche.commentaireClient ?? '—'}</dd>
            </dl>

            {fiche.photosClient.length > 0 && (
                <ul className={styles.photos}>
                    {fiche.photosClient.map((p) => (
                        <li key={p.id}>
                            {/* Ouvre la photo en grand dans un nouvel onglet */}
                            <a href={p.url} target="_blank" rel="noreferrer">
                                <img
                                    src={p.url}
                                    alt="Photo jointe par le client"
                                    className={styles.photo}
                                />
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
