import { useState } from 'react';
import { CalendrierHoraires } from '../../../../../shared/components/CalendrierHoraires/CalendrierHoraires';
import type { Horaire } from '../../../../../shared/types/horaire.types';
import {
    formatRecapitulatif,
    jourDe,
} from '../../../../../shared/utils/horaires';
import { useHorairesCreation } from '../../../hooks/useHorairesCreation';
import type { DemandeVerifiee } from '../../../types/creationIntervention.types';
import styles from './ChoixHoraireCreation.module.scss';

interface ChoixHoraireCreationProps {
    demande: DemandeVerifiee;
    // Début de l'intervention en conflit (ISO), ou null depuis l'onglet
    dateOrigine: string | null;
    onContinuer: (horaire: Horaire) => void;
}

/**
 * Choix de l'horaire (US-02 « Choisir un horaire pour le client 2.0 ») : le
 * calendrier de la réservation, sur les horaires calculés pour l'admin
 * (d'aujourd'hui au 30ᵉ jour, CA01). Le technicien n'est jamais affiché
 * (CA07) : le serveur ne le renvoie pas.
 */
export function ChoixHoraireCreation({
    demande,
    dateOrigine,
    onContinuer,
}: ChoixHoraireCreationProps) {
    const { periode, horaires, isLoading, error } =
        useHorairesCreation(demande);
    const [selection, setSelection] = useState<Horaire | null>(null);

    if (isLoading)
        return <p className={styles.info}>Chargement des horaires…</p>;
    if (error) return <p className={styles.error}>{error}</p>;

    // CA06 : depuis un conflit, ouverture sur la date d'origine si elle est
    // dans la période (à venir) ; sinon, le premier jour disponible. Le jour
    // se lit comme ceux de la grille (même utilitaire).
    const jourOrigine = dateOrigine ? jourDe(dateOrigine) : null;
    const jourInitial =
        jourOrigine &&
        jourOrigine >= periode.debut &&
        jourOrigine <= periode.fin
            ? jourOrigine
            : undefined;

    return (
        <section className={styles.section}>
            <h3 className={styles.titre}>Horaire</h3>

            {horaires.length === 0 ? (
                <p className={styles.info}>
                    Aucun créneau disponible sur les 30 prochains jours.
                </p>
            ) : (
                <>
                    <CalendrierHoraires
                        periode={periode}
                        horaires={horaires}
                        jourInitial={jourInitial}
                        selection={selection}
                        onSelection={setSelection}
                    />
                    {selection && (
                        <p className={styles.recapitulatif}>
                            Horaire choisi :{' '}
                            <strong>{formatRecapitulatif(selection)}</strong>
                        </p>
                    )}
                    <div className={styles.actions}>
                        <button
                            type="button"
                            className={styles.boutonPrincipal}
                            disabled={!selection}
                            onClick={() => selection && onContinuer(selection)}
                        >
                            Continuer
                        </button>
                    </div>
                </>
            )}
        </section>
    );
}
