import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import frLocale from '@fullcalendar/core/locales/fr';
import type { EventClickArg, EventInput } from '@fullcalendar/core';
import { useState } from 'react';
import { useReservation } from '../../../../app/providers/reservationContext/useReservation';
import { useAuth } from '../../../../app/providers/authContext/useAuth';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { BarreJour } from '../BarreJour/BarreJour';
import type { Horaire, PeriodeHoraires } from '../../types/horaire.types';
import {
    demiHeuresDeLaPlage,
    finDeDemiHeure,
    formatRecapitulatif,
    jourDe,
    premierJourDisponible,
} from '../../utils/horaires';
import styles from './CalendrierHoraires.module.scss';

interface CalendrierHorairesProps {
    periode: PeriodeHoraires;
    horaires: Horaire[]; // au moins un (le cas « aucun » est traité en amont)
}

/**
 * Calendrier de l'étape créneau : un jour à la fois, grille fixe 7h–20h
 * (CA01), seulement les heures de début reçues du serveur (CA02). Un clic
 * colore toute la plage de l'intervention (CA06 à CA10), le récapitulatif
 * l'énonce (CA11) et Continuer la mémorise dans la réservation (CA13).
 */
export function CalendrierHoraires({
    periode,
    horaires,
}: CalendrierHorairesProps) {
    const { setCreneau, goToStep } = useReservation();
    const { isAuthenticated } = useAuth();

    // Ouverture sur le premier jour qui a un horaire (CA03). Initialisé une
    // fois : le composant n'est rendu qu'une fois les horaires chargés.
    const [jour, setJour] = useState(() =>
        premierJourDisponible(horaires, periode.debut),
    );
    // Un seul horaire sélectionné : un nouveau clic remplace l'ancien (CA10)
    const [selection, setSelection] = useState<Horaire | null>(null);

    // Calculés au rendu, jamais stockés
    const horairesDuJour = horaires.filter((h) => jourDe(h.debut) === jour);
    const plage = new Set(selection ? demiHeuresDeLaPlage(selection) : []);
    const debutsProposes = new Set(
        horaires.map((h) => new Date(h.debut).getTime()),
    );

    // Chaque demi-heure n'est dessinée qu'une fois (CA08) :
    // - un horaire proposé : un bloc de 30 min, coloré s'il est dans la plage
    //   sélectionnée (CA06) ;
    // - une demi-heure de la plage qui n'est pas une heure de début proposée
    //   (11h00 pour 10h30 – 11h30, CA09) : un bloc ajouté dans la couleur de
    //   sélection, non cliquable (CA07).
    const events: EventInput[] = [
        ...horairesDuJour.map((h) => {
            const debutMs = new Date(h.debut).getTime();
            return {
                id: h.debut,
                start: h.debut,
                end: finDeDemiHeure(debutMs),
                classNames: [
                    plage.has(debutMs)
                        ? styles.creneauSelectionne
                        : styles.creneauPropose,
                ],
                extendedProps: { horaire: h },
            };
        }),
        ...[...plage]
            .filter((t) => !debutsProposes.has(t))
            .map((t) => ({
                id: `plage-${t}`,
                start: new Date(t).toISOString(),
                end: finDeDemiHeure(t),
                classNames: [styles.creneauSelectionne, styles.nonCliquable],
            })),
    ];

    const choisir = (info: EventClickArg) => {
        const horaire = info.event.extendedProps['horaire'] as
            Horaire | undefined;
        if (horaire) setSelection(horaire); // les blocs de plage seuls : ignorés
    };

    // CA13 : l'horaire est mémorisé dans la réservation en cours, puis le
    // tunnel passe à la connexion si besoin, sinon à la confirmation
    const continuer = () => {
        if (!selection) return;
        setCreneau({ dateDebut: selection.debut, dateFin: selection.fin });
        goToStep(isAuthenticated ? 'confirmation' : 'auth');
    };

    return (
        <>
            <div className={styles.calendarWrapper}>
                <BarreJour
                    jour={jour}
                    min={periode.debut}
                    max={periode.fin}
                    onChange={setJour}
                />
                {horairesDuJour.length === 0 ? (
                    <p className={styles.jourVide}>
                        Aucun horaire disponible ce jour.
                    </p>
                ) : (
                    <div className={styles.calendarScrollArea}>
                        {/* key : la grille repart sur le jour choisi */}
                        <FullCalendar
                            key={jour}
                            plugins={[timeGridPlugin, interactionPlugin]}
                            initialView="timeGridDay"
                            initialDate={jour}
                            locale={frLocale}
                            headerToolbar={false}
                            allDaySlot={false}
                            slotMinTime="07:00:00"
                            slotMaxTime="20:00:00"
                            events={events}
                            eventClick={choisir}
                            // Blocs vides : l'heure se lit sur l'axe de gauche
                            eventContent={() => <span />}
                            height="auto"
                        />
                    </div>
                )}
            </div>

            <div className={styles.actions}>
                {selection && (
                    <p className={styles.recapitulatif}>
                        Votre créneau :
                        <strong>{formatRecapitulatif(selection)}</strong>
                    </p>
                )}
                <CTAButton
                    onClick={continuer}
                    disabled={!selection}
                    className={styles.ctaFullWidth}
                >
                    Continuer
                </CTAButton>
                <button
                    className={styles.backButton}
                    onClick={() => goToStep('cycle')}
                >
                    Retour
                </button>
            </div>
        </>
    );
}
