import type { Horaire } from '../../../../../shared/types/horaire.types';
import { formatRecapitulatif } from '../../../../../shared/utils/horaires';
import type { DemandeVerifiee } from '../../../types/creationIntervention.types';
import styles from './RecapitulatifCreation.module.scss';

interface RecapitulatifCreationProps {
    demande: DemandeVerifiee;
    horaire: Horaire;
    isEnvoi: boolean;
    erreur: string | null; // refus du serveur, autre que l'horaire pris
    onConfirmer: () => void;
    onRetour: () => void; // étape précédente : le choix de l'horaire
}

/**
 * Récapitulatif avant la confirmation (US-03 « Confirmer l'intervention pour
 * le client 2.0 ») : ce qui va être réservé. Le technicien n'y est pas : il
 * est attribué à la confirmation (RG7), visible ensuite sur la fiche.
 */
export function RecapitulatifCreation({
    demande,
    horaire,
    isEnvoi,
    erreur,
    onConfirmer,
    onRetour,
}: RecapitulatifCreationProps) {
    const { libelles } = demande;
    const lignes: [string, string][] = [
        ['Client', libelles.client],
        ['Adresse', libelles.adresse],
        ['Cycle', libelles.cycle],
        ['Forfait', libelles.forfait],
        ['Horaire', formatRecapitulatif(horaire)],
    ];
    if (demande.commentaire.trim()) {
        lignes.push(['Commentaire', demande.commentaire.trim()]);
    }

    return (
        <section className={styles.section}>
            <h3 className={styles.titre}>Récapitulatif</h3>
            <dl className={styles.liste}>
                {lignes.map(([libelle, valeur]) => (
                    <div key={libelle} className={styles.ligne}>
                        <dt className={styles.libelle}>{libelle}</dt>
                        <dd className={styles.valeur}>{valeur}</dd>
                    </div>
                ))}
            </dl>

            {erreur && (
                <p className={styles.error} role="alert">
                    {erreur}
                </p>
            )}

            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.boutonPrincipal}
                    onClick={onConfirmer}
                    disabled={isEnvoi}
                >
                    {isEnvoi ? 'Création…' : 'Confirmer l’intervention'}
                </button>
                {/* Étape précédente d'un tunnel : « Retour », lien texte sous
                    le bouton principal (règles d'interface) */}
                <button
                    type="button"
                    className={styles.retour}
                    onClick={onRetour}
                    disabled={isEnvoi}
                >
                    Retour
                </button>
            </div>
        </section>
    );
}
