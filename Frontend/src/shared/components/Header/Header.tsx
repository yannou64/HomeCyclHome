import { useState, useMemo } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../../app/providers/authContext/useAuth';
import { useLogout } from '../../../features/auth/hooks/useLogout';
import { MobileMenu } from './MobileMenu/MobileMenu';
import logoMiniRondWhite from '../../../assets/images/logoMiniRondWhite.webp';
import styles from './Header.module.scss';

type NavLinkItem = { label: string; to: string };

export function Header() {
    const { session, isAuthenticated } = useAuth();
    const { handleLogout } = useLogout();
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    // Calcule les liens de navigation selon le rôle de l'utilisateur
    const navLinks = useMemo<NavLinkItem[]>(() => {
        if (!isAuthenticated) {
            return [
                { label: 'Accueil', to: '/' },
                { label: 'Se Connecter', to: '/login' },
                { label: "S'inscrire", to: '/inscription' },
            ];
        }

        if (session?.role === 'admin') {
            return [{ label: 'Administration', to: '/admin' }];
        }

        // Le technicien a son propre espace (RG2 de « (Technicien) Consulter
        // mes interventions 2.0 ») : s'il revient sur le site, un seul lien
        if (session?.role === 'technicien') {
            return [{ label: 'Mes interventions', to: '/technicien' }];
        }

        // client
        return [
            { label: 'Accueil', to: '/' },
            { label: 'Mes interventions', to: '/interventions' },
            { label: 'Mon profil', to: '/profil' },
        ];
    }, [isAuthenticated, session?.role]);

    return (
        <>
            <header className={styles.header}>
                <div className={styles.inner}>
                    {/* Logo + prénom (desktop uniquement) */}
                    <div className={styles.logoGroup}>
                        <Link to="/" aria-label="Retour à l'accueil">
                            <img
                                src={logoMiniRondWhite}
                                alt="HomeCycl'Home"
                                className={styles.logo}
                            />
                        </Link>
                        {isAuthenticated && session && (
                            <span className={styles.userInfo}>
                                {(() => {
                                    const prenom =
                                        session.prenom.charAt(0).toUpperCase() +
                                        session.prenom.slice(1);
                                    return session.role === 'client'
                                        ? `Bienvenue ${prenom}`
                                        : prenom;
                                })()}
                                {session.role !== 'client' && (
                                    <span
                                        className={
                                            session.role === 'technicien'
                                                ? styles.badgeTechnicien
                                                : styles.badgeAdmin
                                        }
                                        aria-hidden="true"
                                    />
                                )}
                            </span>
                        )}
                    </div>

                    {/* Navigation desktop — masquée sur mobile */}
                    <nav
                        className={styles.desktopNav}
                        aria-label="Navigation principale"
                    >
                        {navLinks.map((link) => (
                            <NavLink
                                key={link.to}
                                to={link.to}
                                className={({ isActive }) =>
                                    isActive
                                        ? `${styles.navLink} ${styles.active}`
                                        : styles.navLink
                                }
                                end={link.to === '/'}
                            >
                                {link.label}
                            </NavLink>
                        ))}
                        {isAuthenticated && (
                            <button
                                className={styles.handleLogoutBtn}
                                onClick={handleLogout}
                            >
                                Déconnexion
                            </button>
                        )}
                    </nav>

                    {/* Bouton hamburger — masqué sur desktop */}
                    <button
                        className={styles.hamburger}
                        onClick={() => setIsMenuOpen(true)}
                        aria-label="Ouvrir le menu"
                        aria-expanded={isMenuOpen}
                    >
                        <svg
                            width="42"
                            height="42"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                        >
                            <line x1="3" y1="6" x2="21" y2="6" />
                            <line x1="3" y1="12" x2="21" y2="12" />
                            <line x1="3" y1="18" x2="21" y2="18" />
                        </svg>
                    </button>
                </div>
            </header>

            {/* Menu mobile drawer */}
            <MobileMenu
                isOpen={isMenuOpen}
                onClose={() => setIsMenuOpen(false)}
                navLinks={navLinks}
                onLogout={handleLogout}
                isAuthenticated={isAuthenticated}
            />
        </>
    );
}
