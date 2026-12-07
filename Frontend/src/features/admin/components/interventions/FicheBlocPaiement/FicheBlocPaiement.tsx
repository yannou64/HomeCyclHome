import type { AdminInterventionDetail } from '../../../types/adminIntervention.types';
import styles from './FicheBlocPaiement.module.scss';

interface FicheBlocPaiementProps {
    fiche: AdminInterventionDetail;
}

const euros = new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
});

/**
 * Bloc paiement de la fiche (RG10, CA07) : la date d'encaissement et le mode
 * de paiement, puis le prix de la prestation et le montant encaissé dans un
 * encadré, qui passe en avertissement avec ⚠ quand ils diffèrent (RG5,
 * décidé par l'API : ecartMontant). Tout est vide tant que rien n'est
 * déclaré. Lecture seule.
 */
export function FicheBlocPaiement({ fiche }: FicheBlocPaiementProps) {
    const { paiement, ecartMontant } = fiche;

    return (
        // display: contents : ses éléments se placent dans la grille du bloc
        // du bas de la fiche (FicheIntervention)
        <div className={styles.bloc}>
            <h3 className={styles.titre}>Paiement</h3>

            <dl className={`${styles.champs} ${styles.dates}`}>
                <dt>Date d&apos;encaissement</dt>
                <dd>
                    {paiement
                        ? new Date(
                              paiement.dateEncaissement,
                          ).toLocaleDateString('fr-FR', {
                              timeZone: 'Europe/Paris',
                          })
                        : '—'}
                </dd>
                <dt>Mode de paiement</dt>
                <dd>{paiement?.modePaiement ?? '—'}</dd>
            </dl>

            {/* Sur la ligne de la saisie du commentaire, même hauteur et même
                arrondi (choix de Yannick du 07/12/2026) */}
            <div
                className={`${styles.montants} ${ecartMontant ? styles.ecart : ''}`}
            >
                {ecartMontant && (
                    <p className={styles.alerte} role="status">
                        <span aria-hidden="true">⚠</span> Écart de montant
                    </p>
                )}
                <dl className={styles.champs}>
                    <dt>Montant de la prestation</dt>
                    <dd className={styles.montant}>
                        {euros.format(fiche.prixFige)}
                    </dd>
                    <dt>Montant encaissé</dt>
                    <dd className={styles.montant}>
                        {paiement
                            ? euros.format(paiement.montantEncaisse)
                            : '—'}
                    </dd>
                </dl>
            </div>
        </div>
    );
}
