import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { couleurAffichee } from '../../../../shared/utils/couleursZones';
import { useFicheInterventionTechnicien } from '../../hooks/useFicheInterventionTechnicien';
import {
    heureCourte,
    jourLong,
    prixEnEuros,
} from '../../utils/formatInterventionTechnicien';
import { adresseEnLigne } from '../../utils/liensContact';
import { BoutonsContact } from '../BoutonsContact/BoutonsContact';
import { PhotosClient } from '../PhotosClient/PhotosClient';
import { ActionsFicheTechnicien } from '../ActionsFicheTechnicien/ActionsFicheTechnicien';
import { DeclarationPaiement } from '../DeclarationPaiement/DeclarationPaiement';
import { ExplicationsAction } from '../ExplicationsAction/ExplicationsAction';
import type { ActionTechnicien } from '../../types/technicienIntervention.types';
import styles from './FicheInterventionTechnicien.module.scss';

interface FicheInterventionTechnicienProps {
    id: string;
}

/**
 * Fiche d'une intervention pour son technicien (US-02 « Ouvrir la fiche de
 * mon intervention 2.0 »). Trois cartes, dans cet ordre (CA14) :
 * - **Intervention** (quoi, quand) : forfait, zone dans sa couleur, date et
 *   heures (CA03), vélo et prix (CA04), commentaire et photos du client (CA05) ;
 * - **Client** (qui, où) : nom, Appeler / Mail / Itinéraire, adresse ;
 * - **Commentaire partagé** (CA07), la communication interne, à part.
 * Les actions restent tout en bas (CA11, RG12). « Déclarer réalisée »
 * remplace la fiche par l'écran « Déclarer le paiement » ; « Annuler
 * l'intervention » et « Signaler un problème », par l'écran « Explications ».
 */
export function FicheInterventionTechnicien({
    id,
}: FicheInterventionTechnicienProps) {
    const { chargement, isLoading, error } = useFicheInterventionTechnicien(id);
    // Vrai pendant la déclaration : l'écran de paiement remplace la fiche
    const [declaration, setDeclaration] = useState(false);
    // L'action en cours d'explication : l'écran « Explications » remplace
    // la fiche ; null : la fiche est affichée
    const [explication, setExplication] = useState<ActionTechnicien | null>(
        null,
    );

    const retour = (
        <Link to="/technicien" className={styles.retour}>
            ← Retour
        </Link>
    );

    // CA02 : plus planifiée (mise en conflit entre-temps) → retour à la liste,
    // qui affiche le message
    if (chargement?.type === 'plusPlanifiee') {
        return (
            <Navigate
                to="/technicien"
                replace
                state={{ message: chargement.message }}
            />
        );
    }

    if (isLoading || !chargement) {
        return (
            <div className={styles.fiche}>
                {retour}
                <p className={error ? styles.erreur : styles.message}>
                    {error ?? 'Chargement de l’intervention…'}
                </p>
            </div>
        );
    }

    const f = chargement.fiche;
    if (declaration) {
        return (
            <DeclarationPaiement
                interventionId={f.id}
                debut={f.debut}
                fin={f.fin}
                onAnnuler={() => setDeclaration(false)}
            />
        );
    }

    if (explication) {
        return (
            <ExplicationsAction
                interventionId={f.id}
                action={explication}
                onRetour={() => setExplication(null)}
            />
        );
    }

    return (
        <article className={styles.fiche}>
            {retour}

            {/* Carte Intervention : quoi et quand */}
            <section className={styles.carte} aria-labelledby="fiche-forfait">
                <header className={styles.tete}>
                    <h1 id="fiche-forfait" className={styles.forfait}>
                        {f.forfait}
                    </h1>
                    {f.zone && (
                        <span
                            className={styles.zone}
                            // Couleur calculée à l'exécution : style inline
                            style={{ color: couleurAffichee(f.zone) }}
                        >
                            {f.zone.nom}
                        </span>
                    )}
                    <p className={styles.quand}>
                        {jourLong(f.debut)}
                        <br />
                        {heureCourte(f.debut)} – {heureCourte(f.fin)}
                    </p>
                </header>

                {/* Libellés de lecture : 16 px, couleur des libellés */}
                <dl className={styles.infos}>
                    <div>
                        <dt>Marque</dt>
                        <dd>{f.cycle.marque}</dd>
                    </div>
                    <div>
                        <dt>Type</dt>
                        <dd>{f.cycle.type}</dd>
                    </div>
                    <div>
                        <dt>Prix de la prestation</dt>
                        <dd>{prixEnEuros(f.prix)}</dd>
                    </div>
                </dl>

                {/* CA05 : chaque emplacement est masqué quand il est vide */}
                {f.commentaireClient && (
                    <div className={styles.bloc}>
                        <h2 className={styles.libelle}>
                            Commentaire du client
                        </h2>
                        <p className={styles.texte}>{f.commentaireClient}</p>
                    </div>
                )}
                {f.photosClient.length > 0 && (
                    <div className={styles.bloc}>
                        <h2 className={styles.libelle}>Photos du client</h2>
                        <PhotosClient photos={f.photosClient} />
                    </div>
                )}
            </section>

            {/* Carte Client : qui et où */}
            <section className={styles.carte} aria-labelledby="fiche-client">
                <h2 id="fiche-client" className={styles.carteTitre}>
                    {f.client.prenom} {f.client.nom}
                </h2>
                <BoutonsContact client={f.client} adresse={f.adresse} />
                <dl className={styles.infos}>
                    <div>
                        <dt>Adresse</dt>
                        <dd>{adresseEnLigne(f.adresse)}</dd>
                    </div>
                </dl>
            </section>

            {/* Carte Commentaire partagé : la communication interne de
                l'entreprise, à part des informations du client */}
            <section
                className={styles.carte}
                aria-labelledby="fiche-commentaire"
            >
                <h2 id="fiche-commentaire" className={styles.carteTitre}>
                    Commentaire partagé
                </h2>
                {f.commentairePartage ? (
                    // Une entrée par ligne, déjà la plus récente en tête (API)
                    <ul className={styles.entrees}>
                        {f.commentairePartage.split('\n').map((entree, i) => (
                            // Index en clé : les entrées ne sont jamais réordonnées
                            <li key={i}>{entree}</li>
                        ))}
                    </ul>
                ) : (
                    <p className={styles.message}>Aucun commentaire.</p>
                )}
            </section>

            <ActionsFicheTechnicien
                declarable={f.declarable}
                onDeclarer={() => setDeclaration(true)}
                onAnnuler={() => setExplication('annulation')}
                onSignaler={() => setExplication('signalement')}
            />
        </article>
    );
}
