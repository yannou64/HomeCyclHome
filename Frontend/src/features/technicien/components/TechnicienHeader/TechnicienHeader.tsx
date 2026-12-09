import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../../../app/providers/authContext/useAuth';
import { useLogout } from '../../../auth/hooks/useLogout';
import { MobileMenu } from '../../../../shared/components/Header/MobileMenu/MobileMenu';
import logoMiniRondWhite from '../../../../assets/images/logoMiniRondWhite.webp';
import styles from './TechnicienHeader.module.scss';

// Les deux entrées du menu (RG2) ; « Déconnexion » est un bouton, pas un lien
const LIENS = [{ label: 'Mes interventions', to: '/technicien' }];

/**
 * En-tête de l'espace technicien (RG2) : logo, nom du technicien (wireframe),
 * et un menu limité à « Mes interventions » et « Déconnexion ».
 * Sur ordinateur, le menu est en ligne ; sur mobile, il passe dans le tiroir
 * orange du site (même forme que le header public), sans les liens légaux.
 */
export function TechnicienHeader() {
    const { session, isAuthenticated } = useAuth();
    const { handleLogout } = useLogout();
    // Ouverture du tiroir : modifiée seulement par les clics (pas d'effet)
    const [menuOuvert, setMenuOuvert] = useState(false);

    return (
        <>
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

                    {/* Navigation en ligne — masquée sur mobile */}
                    <nav className={styles.nav} aria-label="Menu technicien">
                        {LIENS.map((lien) => (
                            <NavLink
                                key={lien.to}
                                to={lien.to}
                                end
                                className={({ isActive }) =>
                                    `${styles.lien} ${isActive ? styles.actif : ''}`
                                }
                            >
                                {lien.label}
                            </NavLink>
                        ))}
                        <button
                            type="button"
                            className={styles.lien}
                            onClick={() => void handleLogout()}
                        >
                            Déconnexion
                        </button>
                    </nav>

                    {/* Bouton hamburger — masqué sur ordinateur */}
                    <button
                        type="button"
                        className={styles.hamburger}
                        onClick={() => setMenuOuvert(true)}
                        aria-label="Ouvrir le menu"
                        aria-expanded={menuOuvert}
                    >
                        <svg
                            width="36"
                            height="36"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            aria-hidden="true"
                        >
                            <line x1="3" y1="6" x2="21" y2="6" />
                            <line x1="3" y1="12" x2="21" y2="12" />
                            <line x1="3" y1="18" x2="21" y2="18" />
                        </svg>
                    </button>
                </div>
            </header>

            {/* Tiroir partagé avec le site : mêmes styles, options du technicien */}
            <MobileMenu
                isOpen={menuOuvert}
                onClose={() => setMenuOuvert(false)}
                navLinks={LIENS}
                onLogout={() => void handleLogout()}
                isAuthenticated={isAuthenticated}
                liensLegaux={false}
                accueil="/technicien"
            />
        </>
    );
}
