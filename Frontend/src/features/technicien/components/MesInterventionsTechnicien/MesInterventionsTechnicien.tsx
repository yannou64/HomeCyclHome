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
    const refus = messageDeRetour(useLocation().state);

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
            {indicateur}
            <h1 className={styles.titre}>Mes interventions</h1>
            {/* CA02 : la fiche demandée n'était plus planifiée */}
            {refus && (
                <p className={styles.erreur} role="alert">
                    {refus}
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

// Message transmis par la fiche quand elle renvoie à la liste (CA02).
// L'état de navigation est de type inconnu : on le vérifie au lieu de le
// transtyper.
function messageDeRetour(state: unknown): string | null {
    return typeof state === 'object' &&
        state !== null &&
        'message' in state &&
        typeof state.message === 'string'
        ? state.message
        : null;
}
