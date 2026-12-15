import { Link } from 'react-router-dom';
import { useLimiteInterventions } from '../../hooks/useLimiteInterventions';
import styles from './AvertissementLimite.module.scss';

/**
 * Bandeau d'avertissement à l'entrée du tunnel (US-01 « Prévenir le client qui
 * a atteint sa limite 2.0 ») : affiché au client connecté qui a déjà 3
 * interventions Planifiées (CA01), avec le lien vers ses interventions
 * (RG19). Il ne bloque rien : le formulaire reste utilisable et le client
 * peut poursuivre (CA02), c'est la confirmation qui refusera la réservation.
 * Texte court (règle « Sobriété des textes », choix de Yannick du
 * 15/12/2026). Sur mobile, il prend la place du logo (PageLayout).
 */
export function AvertissementLimite() {
    const { limiteAtteinte } = useLimiteInterventions();
    if (!limiteAtteinte) return null;

    return (
        <div className={styles.bandeau} role="alert">
            <p className={styles.texte}>
                Limite de 3 interventions planifiées atteinte
            </p>
            <Link to="/interventions" className={styles.lien}>
                Voir mes interventions →
            </Link>
        </div>
    );
}
