import { useState, type FormEvent } from 'react';
import styles from './FicheCommentaire.module.scss';

interface FicheCommentaireProps {
    commentaire: string | null; // le champ partagé, en entier
    onAjouter: (texte: string) => Promise<boolean>; // true : ajout réussi
    isEnvoi: boolean;
    erreur: string | null;
}

/**
 * Commentaire partagé de la fiche (RG10, RG14) : le champ en entier, une
 * entrée par ligne, la plus récente en tête (l'API le renvoie déjà dans cet
 * ordre), puis l'ajout d'un commentaire par l'admin. On ne peut qu'ajouter :
 * aucun bouton ne modifie ni n'efface le texte existant.
 */
export function FicheCommentaire({
    commentaire,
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
        <section className={styles.bloc} aria-labelledby="fiche-commentaire">
            <h3 id="fiche-commentaire" className={styles.titre}>
                Commentaire partagé
            </h3>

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
            </form>
        </section>
    );
}
