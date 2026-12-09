import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../../../app/providers/authContext/useAuth';
import { useLogout } from '../../../auth/hooks/useLogout';
import logoMiniRondWhite from '../../../../assets/images/logoMiniRondWhite.webp';
import styles from './TechnicienHeader.module.scss';

/**
 * En-tête de l'espace technicien (RG2) : logo, nom du technicien (wireframe),
 * et un menu limité à « Mes interventions » et « Déconnexion ». Deux entrées
 * seulement : elles tiennent sur mobile, sans menu hamburger.
 */
export function TechnicienHeader() {
    const { session } = useAuth();
    const { handleLogout } = useLogout();

    return (
        <header className={styles.header}>
            <div className={styles.inner}>
                <Link
                    to="/technicien"
                    className={styles.identite}
                    aria-label="Mes interventions"
                >
                    <img
                        src={logoMiniRondWhite}
                        alt="HomeCycl'Home"
                        className={styles.logo}
                    />
                    <span className={styles.nom}>{session?.prenom}</span>
                </Link>

                <nav className={styles.nav} aria-label="Menu technicien">
                    <NavLink
                        to="/technicien"
                        end
                        className={({ isActive }) =>
                            `${styles.lien} ${isActive ? styles.actif : ''}`
                        }
                    >
                        Mes interventions
                    </NavLink>
                    <button
                        type="button"
                        className={styles.lien}
                        onClick={() => void handleLogout()}
                    >
                        Déconnexion
                    </button>
                </nav>
            </div>
        </header>
    );
}
