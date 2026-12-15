import type { Horaire } from '../../../../../shared/types/horaire.types';
import { formatRecapitulatif } from '../../../../../shared/utils/horaires';
import type { DemandeVerifiee } from '../../../types/creationIntervention.types';
import { EtapeTunnel } from '../../../../../shared/components/EtapeTunnel/EtapeTunnel';
import styles from './RecapitulatifCreation.module.scss';

interface RecapitulatifCreationProps {
    demande: DemandeVerifiee;
    horaire: Horaire;
    isEnvoi: boolean;
    erreur: string | null; // refus du serveur, autre que l'horaire pris
    onConfirmer: () => void;
    onRetour: () => void; // étape précédente : le choix de l'horaire
    onAnnuler: () => void; // quitter la création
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
    onAnnuler,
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
        <EtapeTunnel
            variante="admin"
            titre="Récapitulatif de l’intervention"
            // « ← Retour » en haut : le choix de l'horaire. Plus de lien
            // « Retour » en bas, qui le doublait (recette du 11/12/2026)
            onRetour={isEnvoi ? undefined : onRetour}
            actions={
                <>
                    <button
                        type="button"
                        className={styles.boutonSecondaire}
                        onClick={onAnnuler}
                        disabled={isEnvoi}
                    >
                        Annuler
                    </button>
                    <button
                        type="button"
                        className={styles.boutonPrincipal}
                        onClick={onConfirmer}
                        disabled={isEnvoi}
                    >
                        {isEnvoi ? 'Création…' : 'Confirmer l’intervention'}
                    </button>
                </>
            }
        >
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
        </EtapeTunnel>
    );
}
