import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import frLocale from '@fullcalendar/core/locales/fr';
import type { EventClickArg, EventInput } from '@fullcalendar/core';
import { useState } from 'react';
import { BarreJour } from '../BarreJour/BarreJour';
import type {
    GrilleHoraires,
    Horaire,
    PeriodeHoraires,
} from '../../types/horaire.types';
import {
    demiHeuresDeLaPlage,
    finDeDemiHeure,
    jourDe,
    premierJourDisponible,
} from '../../utils/horaires';
import styles from './CalendrierHoraires.module.scss';

interface CalendrierHorairesProps {
    periode: PeriodeHoraires; // bornes de la navigation, fixées par le serveur
    horaires: Horaire[]; // au moins un (le cas « aucun » est traité en amont)
    grille: GrilleHoraires; // bornes de la grille, fixées par le serveur
    // Jour d'ouverture ; absent : le premier jour qui a un horaire
    jourInitial?: string;
    selection: Horaire | null; // l'horaire choisi, tenu par le parent
    onSelection: (horaire: Horaire) => void;
}

/**
 * Calendrier des horaires, partagé par le tunnel de réservation (US-03
 * « Choisir un horaire et voir la plage occupée 2.0 ») et la création d'une
 * intervention par l'admin (US-02 « Choisir un horaire pour le client
 * 2.0 »). Un jour à la fois, sur une grille bornée par le serveur, la même
 * pour tous les jours (CA01), seulement les heures de début reçues du serveur
 * (CA02). Un clic colore toute la plage de l'intervention (CA06 à CA10).
 *
 * La sélection est tenue par le parent : c'est lui qui affiche le
 * récapitulatif et les boutons de son étape (Continuer, Retour…).
 */
export function CalendrierHoraires({
    periode,
    horaires,
    grille,
    jourInitial,
    selection,
    onSelection,
}: CalendrierHorairesProps) {
    // Jour affiché : initialisé une fois, le composant n'est rendu qu'une
    // fois les horaires chargés. Ouverture par défaut sur le premier jour qui
    // a un horaire (CA03 du tunnel).
    const [jour, setJour] = useState(
        () => jourInitial ?? premierJourDisponible(horaires, periode.debut),
    );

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

    // Un seul horaire sélectionné : un nouveau clic remplace l'ancien (CA10)
    const choisir = (info: EventClickArg) => {
        const horaire = info.event.extendedProps['horaire'] as
            Horaire | undefined;
        if (horaire) onSelection(horaire); // les blocs de plage seuls : ignorés
    };

    return (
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
                // Journée entière, sans défilement interne (recette du
                // 11/12/2026) : height="auto" donne à la grille la hauteur de
                // tous ses créneaux ; c'est la page qui défile si besoin.
                // key : la grille repart sur le jour choisi
                <FullCalendar
                    key={jour}
                    plugins={[timeGridPlugin, interactionPlugin]}
                    initialView="timeGridDay"
                    initialDate={jour}
                    locale={frLocale}
                    headerToolbar={false}
                    allDaySlot={false}
                    // CA01 (RG15) : bornes du serveur, la même grille chaque
                    // jour. Elles sont en heure de Paris, la grille en heure
                    // du navigateur : identiques en France (exception du
                    // fuseau, Frontend/CLAUDE.md section 9)
                    slotMinTime={`${grille.debut}:00`}
                    slotMaxTime={`${grille.fin}:00`}
                    events={events}
                    eventClick={choisir}
                    // Blocs vides : l'heure se lit sur l'axe de gauche
                    eventContent={() => <span />}
                    height="auto"
                />
            )}
        </div>
    );
}
