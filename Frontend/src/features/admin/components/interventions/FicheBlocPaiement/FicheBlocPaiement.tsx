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
 * Bloc paiement de la fiche (RG10, CA07) : prix figé, montant encaissé, date
 * d'encaissement, mode de paiement ; vide tant que rien n'est déclaré. Le
 * marqueur d'écart (RG5) est décidé par l'API (ecartMontant).
 */
export function FicheBlocPaiement({ fiche }: FicheBlocPaiementProps) {
    const { paiement } = fiche;

    return (
        <section className={styles.bloc} aria-labelledby="fiche-paiement">
            <h3 id="fiche-paiement" className={styles.titre}>
                Paiement
            </h3>
            <dl className={styles.champs}>
                <dt>Prix de la prestation</dt>
                <dd>{euros.format(fiche.prixFige)}</dd>
                <dt>Montant encaissé</dt>
                <dd>
                    {paiement ? euros.format(paiement.montantEncaisse) : '—'}
                    {fiche.ecartMontant && (
                        <span className={styles.ecart} role="status">
                            Écart de montant
                        </span>
                    )}
                </dd>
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
        </section>
    );
}
