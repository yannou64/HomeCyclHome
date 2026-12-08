import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import frLocale from '@fullcalendar/core/locales/fr';
import type { DatesSetArg, DayCellContentArg } from '@fullcalendar/core';
import type { CSSProperties } from 'react';
import type {
    CouvertureMois,
    ZoneCouverte,
} from '../../../types/planning.types';
import { jourDeCase, moisDeCase } from '../../../utils/jourCalendrier';
import { couleurAffichee } from '../../../../../shared/utils/couleursZones';
import styles from './CalendrierCouverture.module.scss';

interface CalendrierCouvertureProps {
    couverture: CouvertureMois;
    datePivot: string; // 'AAAA-MM-JJ', mise en évidence
    onMoisChange: (mois: string) => void; // flèches : mois précédent ou suivant
    onChoisirDate: (jour: string) => void; // clic sur un jour : date pivot
    // Mois ouvert au montage : celui de cette date. Absente : la date du jour
    // (page de couverture). La page d'un technicien s'ouvre à la date pivot.
    dateInitiale?: string;
    // Cases plus hautes (page Planning, où le calendrier s'étend jusqu'au
    // titre) ; absente : cases compactes (page d'un technicien)
    aere?: boolean;
    // Faux : pas de flèches, le calendrier montre un seul mois (fiche d'une
    // intervention, où il sert à situer le jour, pas à naviguer). Défaut :
    // vrai, les flèches changent de mois.
    navigable?: boolean;
}

/**
 * Calendrier du mois (US-01 « Consulter le calendrier de couverture et
 * choisir une date 2.0 ») : chaque jour porte un point par zone couverte, de
 * la couleur de la zone (gris clair si elle est inactive). Réutilisé tel quel
 * par la page d'un technicien, dont l'API renvoie le même format réduit à lui
 * (un seul point par jour). Vue mois de
 * FullCalendar, comme le calendrier de réservation (choix de Yannick).
 */
export function CalendrierCouverture({
    couverture,
    datePivot,
    onMoisChange,
    onChoisirDate,
    dateInitiale,
    aere = false,
    navigable = true,
}: CalendrierCouvertureProps) {
    // Zones de chaque jour couvert, pour retrouver vite celles d'une case
    const zonesParJour = new Map(
        couverture.jours.map((j) => [j.jour, j.zones]),
    );

    return (
        <div className={`${styles.calendrier} ${aere ? styles.aere : ''}`}>
            <FullCalendar
                plugins={[dayGridPlugin, interactionPlugin]}
                initialView="dayGridMonth"
                // Lu une seule fois, au montage : le mois de la date initiale,
                // à défaut celui du jour (RG4 de la couverture)
                initialDate={dateInitiale ?? couverture.aujourdHui}
                locale={frLocale}
                // Sans flèches, seul le titre du mois reste. datesSet est tout
                // de même appelé au montage : onMoisChange charge alors le
                // mois affiché.
                headerToolbar={
                    navigable
                        ? { left: 'prev', center: 'title', right: 'next' }
                        : { left: '', center: 'title', right: '' }
                }
                fixedWeekCount={false}
                height="auto"
                datesSet={(arg: DatesSetArg) =>
                    onMoisChange(moisDeCase(arg.view.currentStart))
                }
                dateClick={(arg) => onChoisirDate(jourDeCase(arg.date))}
                dayCellClassNames={(arg) =>
                    jourDeCase(arg.date) === datePivot
                        ? [styles.selectionne]
                        : []
                }
                dayCellContent={(arg: DayCellContentArg) => (
                    <ContenuCase
                        numero={arg.dayNumberText}
                        zones={zonesParJour.get(jourDeCase(arg.date)) ?? []}
                    />
                )}
            />
        </div>
    );
}

interface ContenuCaseProps {
    numero: string;
    zones: ZoneCouverte[];
}

/** Un point par zone couverte ce jour-là (RG3), puis le numéro, sur une ligne. */
function ContenuCase({ numero, zones }: ContenuCaseProps) {
    return (
        <div className={styles.case}>
            <span className={styles.numero}>{numero}</span>
            <span className={styles.points}>
                {zones.map((z) => (
                    <span
                        key={z.id}
                        className={styles.point}
                        // Teinte calculée à l'exécution : variable CSS
                        style={
                            {
                                '--point-couleur': couleurAffichee(z),
                            } as CSSProperties
                        }
                        title={z.nomZone}
                    />
                ))}
            </span>
        </div>
    );
}
