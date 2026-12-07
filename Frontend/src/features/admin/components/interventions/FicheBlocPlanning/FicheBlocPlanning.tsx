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
 * Bloc planning de la fiche (RG10) : zone, adresse et carte, technicien, son
 * calendrier du mois (centré sur l'intervention), puis la journée réduite au
 * seul bloc de l'intervention (CA04) — ou « plus de créneau » (RG11).
 */
export function FicheBlocPlanning({
    fiche,
    jour,
    calendrier,
    onMoisChange,
}: FicheBlocPlanningProps) {
    const { zone, adresse, technicien, plusDeCreneau, journee } =
        fiche.planning;
    const adresseEnClair = `${adresse.numero ? `${adresse.numero} ` : ''}${adresse.rue}, ${adresse.codePostal} ${adresse.ville}`;

    return (
        <section className={styles.bloc} aria-labelledby="fiche-planning">
            <h3 id="fiche-planning" className={styles.titre}>
                Planning
            </h3>
            <dl className={styles.champs}>
                <dt>Zone</dt>
                {/* « — » : plus de créneau, donc plus de zone (écart du 07/12/2026) */}
                <dd>{zone?.nom ?? '—'}</dd>
                <dt>Adresse</dt>
                <dd>{adresseEnClair}</dd>
                <dt>Technicien</dt>
                <dd>
                    {technicien.prenom} {technicien.nom}
                </dd>
            </dl>

            <CarteAdresse
                latitude={adresse.latitude}
                longitude={adresse.longitude}
                libelle={adresseEnClair}
            />

            <div className={styles.grille}>
                {calendrier && (
                    <div className={styles.calendrier}>
                        <CalendrierCouverture
                            couverture={calendrier}
                            datePivot={jour}
                            dateInitiale={jour}
                            onMoisChange={onMoisChange}
                            onChoisirDate={aucuneAction}
                        />
                    </div>
                )}

                {/* RG11 : décidé par l'API (plusDeCreneau), l'écran l'affiche */}
                {plusDeCreneau || !journee ? (
                    <p className={styles.plusDeCreneau}>Plus de créneau</p>
                ) : (
                    <JourneeTechnicien date={journee.date} journee={journee} />
                )}
            </div>
        </section>
    );
}
