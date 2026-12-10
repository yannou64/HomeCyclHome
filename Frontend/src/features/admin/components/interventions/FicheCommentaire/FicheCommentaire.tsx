import { useState, type FormEvent } from 'react';
import styles from './FicheCommentaire.module.scss';

interface FicheCommentaireProps {
    commentaire: string | null; // le champ partagé, en entier
    photosTechnicien: { id: string; url: string }[]; // RG10, écart W2
    onAjouter: (texte: string) => Promise<boolean>; // true : ajout réussi
    isEnvoi: boolean;
    erreur: string | null;
}

/**
 * Commentaire partagé de la fiche (RG10, RG14) : le champ en entier, une
 * entrée par ligne, la plus récente en tête (l'API le renvoie déjà dans cet
 * ordre), puis l'ajout d'un commentaire par l'admin. On ne peut qu'ajouter :
 * aucun bouton ne modifie ni n'efface le texte existant. Sous le texte, les
 * photos jointes par le technicien (RG10, écart W2, CA20), séparées de
 * celles du client, qui restent dans le bloc client.
 */
export function FicheCommentaire({
    commentaire,
    photosTechnicien,
    onAjouter,
    isEnvoi,
    erreur,
}: FicheCommentaireProps) {
    const [texte, setTexte] = useState('');
    // Chaque ajout est une ligne « JJ/MM/AAAA HH:MM — Auteur : texte »
    const entrees = commentaire ? commentaire.split('\n') : [];

    const envoyer = async (e: FormEvent) => {
        e.preventDefault();
        // Vidé seulement si l'ajout a réussi : sinon l'admin garde sa saisie
        if (await onAjouter(texte)) setTexte('');
    };

    return (
        // display: contents : ses éléments se placent dans la grille du bloc
        // du bas de la fiche (FicheIntervention), pour que la saisie soit sur
        // la même ligne que l'encadré des montants
        <div className={styles.bloc}>
            <h3 className={styles.titre}>Commentaire partagé</h3>

            {entrees.length > 0 ? (
                <ul className={styles.entrees}>
                    {entrees.map((entree, i) => (
                        // Index en clé : les entrées ne sont jamais réordonnées
                        <li key={i}>{entree}</li>
                    ))}
                </ul>
            ) : (
                <p className={styles.vide}>Aucun commentaire.</p>
            )}

            {/* Rien à montrer sans photo : la zone de la grille reste vide */}
            {photosTechnicien.length > 0 && (
                <div className={styles.photosTechnicien}>
                    <p className={styles.labelPhotos}>Photos du technicien</p>
                    <ul className={styles.photos}>
                        {photosTechnicien.map((p) => (
                            <li key={p.id}>
                                {/* Ouvre la photo en grand dans un nouvel
                                    onglet, comme celles du client */}
                                <a
                                    href={p.url}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <img
                                        src={p.url}
                                        alt="Photo jointe par le technicien"
                                        className={styles.photo}
                                    />
                                </a>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* Le formulaire est lui aussi transparent pour la grille ; il
                reste un vrai formulaire (envoi par Entrée, bouton submit) */}
            <form className={styles.formulaire} onSubmit={envoyer}>
                <label htmlFor="commentaire-admin" className={styles.label}>
                    Ajouter un commentaire
                </label>
                <textarea
                    id="commentaire-admin"
                    className={styles.saisie}
                    value={texte}
                    onChange={(e) => setTexte(e.target.value)}
                    rows={3}
                />
                <div className={styles.envoi}>
                    {erreur && (
                        <p className={styles.erreur} role="alert">
                            {erreur}
                        </p>
                    )}
                    <button
                        type="submit"
                        className={styles.bouton}
                        // Vide ou fait d'espaces : l'API le refuserait (CA12)
                        disabled={isEnvoi || texte.trim() === ''}
                    >
                        {isEnvoi ? 'Ajout…' : 'Ajouter'}
                    </button>
                </div>
            </form>
        </div>
    );
}
