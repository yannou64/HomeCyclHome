import { useState } from 'react';
import { CalendrierHoraires } from '../../../../../shared/components/CalendrierHoraires/CalendrierHoraires';
import { EtapeTunnel } from '../../../../../shared/components/EtapeTunnel/EtapeTunnel';
import type { Horaire } from '../../../../../shared/types/horaire.types';
import { jourDe } from '../../../../../shared/utils/horaires';
import { useHorairesCreation } from '../../../hooks/useHorairesCreation';
import type { DemandeVerifiee } from '../../../types/creationIntervention.types';
import styles from './ChoixHoraireCreation.module.scss';

interface ChoixHoraireCreationProps {
    demande: DemandeVerifiee;
    // Début de l'intervention en conflit (ISO), ou null depuis l'onglet
    dateOrigine: string | null;
    // Refus du serveur à la confirmation (horaire pris entre-temps, CA08 de
    // US-03), affiché au-dessus du calendrier relu
    message: string | null;
    onContinuer: (horaire: Horaire) => void;
    onRetour: () => void; // étape précédente : la demande
    onAnnuler: () => void; // quitter la création
}

/**
 * Choix de l'horaire (US-02 « Choisir un horaire pour le client 2.0 ») : le
 * calendrier de la réservation, sur les horaires calculés pour l'admin
 * (d'aujourd'hui au 30ᵉ jour, CA01). Le technicien n'est jamais affiché
 * (CA07) : le serveur ne le renvoie pas. Pas de récapitulatif « Horaire
 * choisi » : la plage colorée montre déjà la sélection (règle « Sobriété des
 * textes »).
 */
export function ChoixHoraireCreation({
    demande,
    dateOrigine,
    message,
    onContinuer,
    onRetour,
    onAnnuler,
}: ChoixHoraireCreationProps) {
    const { periode, horaires, grille, isLoading, error } =
        useHorairesCreation(demande);
    const [selection, setSelection] = useState<Horaire | null>(null);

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

    // La grille n'existe que s'il y a des horaires (null sinon)
    const disponibles = !isLoading && !error && grille !== null;

    // Le contenu change selon l'état ; la card, le titre et les boutons
    // restent : « ← Retour » et « Annuler » sont toujours disponibles
    let contenu;
    if (isLoading) {
        contenu = <p className={styles.info}>Chargement des horaires…</p>;
    } else if (error) {
        contenu = <p className={styles.error}>{error}</p>;
    } else if (!grille) {
        contenu = (
            <p className={styles.info}>
                Aucun créneau disponible sur les 30 prochains jours.
            </p>
        );
    } else {
        contenu = (
            <CalendrierHoraires
                periode={periode}
                horaires={horaires}
                grille={grille}
                jourInitial={jourInitial}
                selection={selection}
                onSelection={setSelection}
            />
        );
    }

    return (
        <EtapeTunnel
            variante="admin"
            titre="Choisir l’horaire"
            onRetour={onRetour}
            actions={
                <>
                    {/* « Annuler » juste à gauche de « Continuer » */}
                    <button
                        type="button"
                        className={styles.boutonSecondaire}
                        onClick={onAnnuler}
                    >
                        Annuler
                    </button>
                    {disponibles && (
                        <button
                            type="button"
                            className={styles.boutonPrincipal}
                            disabled={!selection}
                            onClick={() => selection && onContinuer(selection)}
                        >
                            Continuer
                        </button>
                    )}
                </>
            }
        >
            {message && (
                <p className={styles.error} role="alert">
                    {message}
                </p>
            )}
            {contenu}
        </EtapeTunnel>
    );
}
