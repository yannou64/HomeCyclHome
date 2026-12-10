import { useState } from 'react';
import {
    RECHERCHE_MIN,
    useRechercheClients,
} from '../../../hooks/useRechercheClients';
import type { ClientCreation } from '../../../types/creationIntervention.types';
import styles from './RechercheClient.module.scss';

interface RechercheClientProps {
    onChoisir: (client: ClientCreation) => void;
}

/**
 * Recherche d'un client existant (RG2) : nom, prénom, e-mail ou téléphone,
 * à partir de deux caractères (CA06, CA07). Une recherche sans résultat le
 * dit clairement.
 */
export function RechercheClient({ onChoisir }: RechercheClientProps) {
    // La saisie est un état de ce seul champ : modifiée à chaque frappe
    const [saisie, setSaisie] = useState('');
    const { clients, isLoading, error, active } = useRechercheClients(saisie);

    return (
        <div className={styles.champ}>
            <label className={styles.label} htmlFor="recherche-client">
                Client
            </label>
            <input
                id="recherche-client"
                type="search"
                className={styles.input}
                value={saisie}
                onChange={(e) => setSaisie(e.target.value)}
                placeholder="Nom, prénom, e-mail ou téléphone"
                autoComplete="off"
                autoFocus
            />

            {!active && saisie.trim().length > 0 && (
                <p className={styles.aide}>
                    Saisissez au moins {RECHERCHE_MIN} caractères.
                </p>
            )}
            {error && <p className={styles.error}>{error}</p>}
            {active && isLoading && <p className={styles.aide}>Recherche…</p>}
            {active && !isLoading && !error && clients.length === 0 && (
                <p className={styles.aide}>Aucun client ne correspond.</p>
            )}

            {clients.length > 0 && (
                <ul className={styles.resultats}>
                    {clients.map((c) => (
                        <li key={c.id}>
                            <button
                                type="button"
                                className={styles.resultat}
                                onClick={() => onChoisir(c)}
                            >
                                <span className={styles.nom}>
                                    {c.prenom} {c.nom}
                                </span>
                                <span className={styles.contact}>
                                    {c.email} · {c.telephone}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
