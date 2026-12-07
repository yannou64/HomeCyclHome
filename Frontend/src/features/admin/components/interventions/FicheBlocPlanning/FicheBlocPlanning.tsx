import { couleurAffichee } from '../../../../../shared/utils/couleursZones';
import type { AdminInterventionDetail } from '../../../types/adminIntervention.types';
import type { CalendrierTechnicien } from '../../../types/planning.types';
import { CalendrierCouverture } from '../../planning/CalendrierCouverture/CalendrierCouverture';
import { JourneeTechnicien } from '../../planning/JourneeTechnicien/JourneeTechnicien';
import { CarteAdresse } from '../CarteAdresse/CarteAdresse';
import styles from './FicheBlocPlanning.module.scss';

interface FicheBlocPlanningProps {
    fiche: AdminInterventionDetail;
    jour: string; // jour de Paris de l'intervention, 'AAAA-MM-JJ'
    calendrier: CalendrierTechnicien | null; // null pendant le chargement
    onMoisChange: (mois: string) => void;
}

// Le calendrier est en lecture seule : cliquer un jour ne fait rien
const aucuneAction = () => undefined;

/**
 * Bloc « Planning du technicien » de la fiche (RG10), en deux colonnes de
 * même hauteur :
 * - à gauche, le calendrier du mois en haut, la carte en bas (alignée sur le
 *   bas de la journée), et entre les deux, centrées, la zone (dans sa
 *   couleur, écart W4) et l'adresse ;
 * - à droite, la journée réduite au seul bloc de l'intervention (CA04), ou
 *   « plus de créneau » (RG11), alignée en haut sur le calendrier.
 * Le nom du technicien est dans le titre du bloc.
 */
export function FicheBlocPlanning({
    fiche,
    jour,
    calendrier,
    onMoisChange,
}: FicheBlocPlanningProps) {
    const { zone, adresse, technicien, plusDeCreneau, journee } =
        fiche.planning;
    const rue = `${adresse.numero ? `${adresse.numero} ` : ''}${adresse.rue}`;
    const ville = `${adresse.codePostal} ${adresse.ville}`;

    return (
        <section className={styles.bloc} aria-labelledby="fiche-planning">
            {/* Le nom du technicien est dans le titre : la journée commence
                ainsi à la même hauteur que le calendrier */}
            <h3 id="fiche-planning" className={styles.titre}>
                Planning du technicien ·{' '}
                <span className={styles.technicien}>
                    {technicien.prenom} {technicien.nom}
                </span>
            </h3>
            <div className={styles.colonnes}>
                <div className={styles.lieu}>
                    {calendrier && (
                        <CalendrierCouverture
                            couverture={calendrier}
                            datePivot={jour}
                            dateInitiale={jour}
                            onMoisChange={onMoisChange}
                            onChoisirDate={aucuneAction}
                            navigable={false}
                        />
                    )}

                    {/* Centrées dans l'espace entre calendrier et carte */}
                    <div className={styles.adresse}>
                        {zone ? (
                            <h4
                                className={styles.zone}
                                // Couleur calculée à l'exécution : style inline
                                style={{ color: couleurAffichee(zone) }}
                            >
                                {zone.nom}
                            </h4>
                        ) : (
                            // Plus de créneau, donc plus de zone (écart du
                            // 07/12/2026)
                            <h4 className={styles.zoneInconnue}>
                                Zone inconnue
                            </h4>
                        )}
                        <address>
                            {rue}
                            <br />
                            {ville}
                        </address>
                    </div>

                    <CarteAdresse
                        latitude={adresse.latitude}
                        longitude={adresse.longitude}
                        libelle={`${rue}, ${ville}`}
                    />
                </div>

                <div className={styles.journee}>
                    {/* RG11 : décidé par l'API (plusDeCreneau) */}
                    {plusDeCreneau || !journee ? (
                        <p className={styles.plusDeCreneau}>Plus de créneau</p>
                    ) : (
                        <JourneeTechnicien
                            date={journee.date}
                            journee={journee}
                        />
                    )}
                </div>
            </div>
        </section>
    );
}
