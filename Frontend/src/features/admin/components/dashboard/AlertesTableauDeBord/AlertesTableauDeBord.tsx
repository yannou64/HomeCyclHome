import { AlertTriangle, CalendarClock, ClipboardCheck } from 'lucide-react';
import type { AlertesTableauDeBord as Alertes } from '../../../types/dashboard.types';
import { hexDeCouleur } from '../../../../../shared/utils/couleursZones';
import { formaterJourCourt } from '../../../utils/jourCalendrier';
import { PastilleCouleur } from '../../zones/PastilleCouleur/PastilleCouleur';
import styles from './AlertesTableauDeBord.module.scss';

interface AlertesTableauDeBordProps {
    alertes: Alertes;
}

/**
 * Alertes du tableau de bord (« Consulter les alertes du tableau de bord
 * 2.0 ») : en tête de page, dans l'ordre conflits, couverture, à clôturer
 * (RG2). L'API renvoie les trois, même à zéro : c'est ici qu'une alerte à
 * zéro est masquée, et que « Rien à traiter » remplace l'ensemble quand il
 * ne reste rien (RG8, séquence de l'US-01, étape 12).
 */
export function AlertesTableauDeBord({ alertes }: AlertesTableauDeBordProps) {
    const { conflits, couverture, aCloturer } = alertes;

    // Rien n'est calculé ici : seulement la décision d'afficher ou non
    if (conflits === 0 && couverture.length === 0 && aCloturer === 0) {
        return <p className={styles.rien}>Rien à traiter</p>;
    }

    return (
        <section className={styles.alertes} aria-label="Alertes">
            {conflits > 0 && (
                <div className={styles.alerte}>
                    <AlertTriangle className={styles.icone} aria-hidden />
                    <span className={styles.titre}>
                        Interventions en conflit
                    </span>
                    <span className={styles.nombre}>{conflits}</span>
                </div>
            )}

            {couverture.length > 0 && (
                <div className={styles.alerte}>
                    <CalendarClock className={styles.icone} aria-hidden />
                    <span className={styles.titre}>
                        Couverture qui s'épuise
                    </span>
                    {/* Zones déjà triées par l'API (RG5) */}
                    <ul className={styles.zones}>
                        {couverture.map((z) => (
                            <li key={z.id} className={styles.zone}>
                                <PastilleCouleur
                                    hex={hexDeCouleur(z.couleur)}
                                />
                                <span className={styles.nomZone}>{z.nom}</span>
                                <span className={styles.etat}>
                                    {z.couverteJusquau
                                        ? `couverte jusqu'au ${formaterJourCourt(z.couverteJusquau)}`
                                        : 'plus aucun créneau'}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {aCloturer > 0 && (
                <div className={styles.alerte}>
                    <ClipboardCheck className={styles.icone} aria-hidden />
                    <span className={styles.titre}>
                        Interventions à clôturer
                    </span>
                    <span className={styles.nombre}>{aCloturer}</span>
                </div>
            )}
        </section>
    );
}
