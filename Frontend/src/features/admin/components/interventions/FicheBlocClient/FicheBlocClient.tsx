import type { AdminInterventionDetail } from '../../../types/adminIntervention.types';
import styles from './FicheBlocClient.module.scss';

interface FicheBlocClientProps {
    fiche: AdminInterventionDetail;
}

/**
 * Bloc client de la fiche (RG10, CA02) : coordonnées à gauche ; forfait et
 * vélo à droite ; commentaire et photos du client dessous, sur toute la
 * largeur (choix de Yannick du 07/12/2026, adapté du wireframe).
 */
export function FicheBlocClient({ fiche }: FicheBlocClientProps) {
    const { client, cycle } = fiche;

    return (
        <section className={styles.bloc} aria-labelledby="fiche-client">
            <h3 id="fiche-client" className={styles.titre}>
                Client
            </h3>
            {/* Coordonnées à gauche ; forfait et vélo à droite */}
            <div className={styles.colonnes}>
                <dl className={styles.champs}>
                    <dt>Téléphone</dt>
                    <dd>
                        <a href={`tel:${client.telephone}`}>
                            {client.telephone}
                        </a>
                    </dd>
                    <dt>E-mail</dt>
                    <dd>
                        <a href={`mailto:${client.email}`}>{client.email}</a>
                    </dd>
                </dl>

                <dl className={styles.champs}>
                    <dt>Forfait</dt>
                    <dd>{fiche.forfaitNom}</dd>
                    <dt>Marque du vélo</dt>
                    <dd>{cycle.marque}</dd>
                    <dt>Type de vélo</dt>
                    <dd>
                        {cycle.type}
                        <span className={styles.secondaire}>
                            {' '}
                            ({cycle.libelle})
                        </span>
                    </dd>
                </dl>
            </div>

            {/* Commentaire et photos du client, sur toute la largeur */}
            <p className={styles.label}>Commentaire du client</p>
            <p className={styles.cadre}>
                {fiche.commentaireClient ?? (
                    <span className={styles.secondaire}>
                        Aucun commentaire.
                    </span>
                )}
            </p>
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
