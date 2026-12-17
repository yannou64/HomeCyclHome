import type { JourActivite } from '../../../types/dashboard.types';
import { jourEnClair, SERIES } from './dessinHistogramme';
import styles from './HistogrammeMois.module.scss';

interface TableauHistogrammeProps {
    jours: JourActivite[];
    aujourdhui: string; // 'AAAA-MM-JJ' : sa ligne le dit, comme le repère
}

/**
 * Les valeurs de l'histogramme du mois en tableau, lu par les lecteurs
 * d'écran seulement (classe `lecteurEcran`, masquée à l'œil) : le dessin
 * seul ne transmet rien à qui ne le voit pas.
 */
export function TableauHistogramme({
    jours,
    aujourdhui,
}: TableauHistogrammeProps) {
    return (
        <table className={styles.lecteurEcran}>
            <caption>Interventions par jour du mois</caption>
            <thead>
                <tr>
                    <th scope="col">Jour</th>
                    {SERIES.map((s) => (
                        <th key={s.cle} scope="col">
                            {s.libelle}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {jours.map((j) => (
                    <tr key={j.jour}>
                        <th scope="row">
                            {jourEnClair(j.jour)}
                            {j.jour === aujourdhui && " (aujourd'hui)"}
                        </th>
                        {SERIES.map((s) => (
                            <td key={s.cle}>{j[s.cle]}</td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
