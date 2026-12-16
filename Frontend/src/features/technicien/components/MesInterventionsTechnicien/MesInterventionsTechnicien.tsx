import type { CSSProperties } from 'react';
import { useLocation } from 'react-router-dom';
import { useMesInterventionsTechnicien } from '../../hooks/useMesInterventionsTechnicien';
import { useTirerPourActualiser } from '../../hooks/useTirerPourActualiser';
import type { InterventionTechnicien } from '../../types/technicienIntervention.types';
import { CarteInterventionTechnicien } from '../CarteInterventionTechnicien/CarteInterventionTechnicien';
import styles from './MesInterventionsTechnicien.module.scss';

type Section = {
    titre: string;
    vide: string; // RG9 : une phrase courte quand la section est vide
    liste: InterventionTechnicien[];
    minimaliste: boolean;
};

/**
 * « Mes interventions » du technicien (US-01). Trois sections dans l'ordre
 * Non traitées, Aujourd'hui, À venir (CA06), affichées telles que l'API les
 * classe. Rechargée à chaque affichage et en tirant vers le bas (RG14).
 */
export function MesInterventionsTechnicien() {
    const { sections, isLoading, error, reload } =
        useMesInterventionsTechnicien();
    const { distance, pret } = useTirerPourActualiser(reload);
    const retour = messageDeRetour(useLocation().state);

    // Indicateur du geste : il descend avec le doigt (valeur calculée à
    // l'exécution : variable CSS en style inline)
    const indicateur = (distance > 0 || (isLoading && sections)) && (
        <p
            className={styles.actualisation}
            style={{ '--tirage': `${distance}px` } as CSSProperties}
            aria-live="polite"
        >
            {isLoading
                ? 'Actualisation…'
                : pret
                  ? 'Relâchez pour actualiser'
                  : 'Tirez pour actualiser'}
        </p>
    );

    // Premier chargement : rien à montrer encore
    if (!sections) {
        return (
            <p className={error ? styles.erreur : styles.message}>
                {error ?? 'Chargement de vos interventions…'}
            </p>
        );
    }

    const liste: Section[] = [
        {
            titre: 'Non traitées',
            vide: 'Aucune intervention à déclarer.',
            liste: sections.nonTraitees,
            minimaliste: true,
        },
        {
            titre: "Aujourd'hui",
            vide: "Aucune intervention aujourd'hui.",
            liste: sections.aujourdhui,
            minimaliste: false,
        },
        {
            titre: 'À venir',
            vide: 'Aucune intervention à venir.',
            liste: sections.aVenir,
            minimaliste: false,
        },
    ];
    const aucune = liste.every((s) => s.liste.length === 0);

    return (
        <div className={styles.wrapper}>
            {/* Titre en bandeau fixe en haut ; l'indicateur du « tirer pour
                actualiser » descend sous lui, avec la liste */}
            <h1 className={styles.titre}>Mes interventions</h1>
            {indicateur}
            {/* Message transmis par l'écran précédent : un refus (la fiche
                n'était plus planifiée, CA02) ou un succès (« Intervention
                déclarée », RG9 de « Déclarer une intervention réalisée ») */}
            {retour && (
                <p
                    className={
                        retour.succes ? styles.confirmation : styles.erreur
                    }
                    role={retour.succes ? 'status' : 'alert'}
                >
                    {retour.texte}
                </p>
            )}
            {/* Une actualisation qui échoue garde la liste précédente */}
            {error && <p className={styles.erreur}>{error}</p>}

            {aucune ? (
                // RG9 : sans aucune intervention, un message unique
                <p className={styles.message}>
                    Vous n&apos;avez aucune intervention planifiée.
                </p>
            ) : (
                liste.map((s) => (
                    <section key={s.titre} className={styles.section}>
                        {/* Titre entre deux traits (wireframe) */}
                        <h2 className={styles.sectionTitre}>{s.titre}</h2>
                        {s.liste.length === 0 ? (
                            <p className={styles.vide}>{s.vide}</p>
                        ) : (
                            <ul className={styles.cards}>
                                {s.liste.map((i) => (
                                    <li key={i.id}>
                                        <CarteInterventionTechnicien
                                            intervention={i}
                                            minimaliste={s.minimaliste}
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                ))
            )}
        </div>
    );
}

// Message transmis par l'écran qui renvoie à la liste : `{ message }` pour
// un refus, `{ message, succes: true }` pour un succès. L'état de
// navigation est de type inconnu : on le vérifie au lieu de le transtyper.
function messageDeRetour(
    state: unknown,
): { texte: string; succes: boolean } | null {
    if (
        typeof state !== 'object' ||
        state === null ||
        !('message' in state) ||
        typeof state.message !== 'string'
    ) {
        return null;
    }
    return {
        texte: state.message,
        succes: 'succes' in state && state.succes === true,
    };
}
