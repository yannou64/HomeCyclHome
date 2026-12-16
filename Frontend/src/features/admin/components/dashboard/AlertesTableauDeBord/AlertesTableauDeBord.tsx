import { AlertTriangle, CalendarClock, ClipboardCheck } from 'lucide-react';
import type { AlertesTableauDeBord as Alertes } from '../../../types/dashboard.types';
import { hexDeCouleur } from '../../../../../shared/utils/couleursZones';
import { formaterJourCourt } from '../../../utils/jourCalendrier';
import { PastilleCouleur } from '../../zones/PastilleCouleur/PastilleCouleur';
import { CarteTableauDeBord } from '../CarteTableauDeBord/CarteTableauDeBord';
import styles from './AlertesTableauDeBord.module.scss';

interface AlertesTableauDeBordProps {
    alertes: Alertes;
    // Clic sur une alerte (« Ouvrir la page de traitement d'une alerte 2.0 »)
    onOuvrirConflits: () => void; // onglet Interventions sur Conflits (RG3)
    onOuvrirCouverture: () => void; // page Planning à aujourd'hui (RG5)
    onOuvrirACloturer: () => void; // onglet Interventions sur À clôturer (RG7)
}

/**
 * Alertes du tableau de bord (« Consulter les alertes du tableau de bord
 * 2.0 »), deuxième thème de la page (écart E13). L'API renvoie les trois
 * alertes, même à zéro : c'est ici qu'une alerte à zéro est masquée, et que
 * « Rien à traiter » remplace l'ensemble quand il ne reste rien (RG8,
 * séquence de l'US-01, étape 12).
 *
 * Disposition (E13) : la couverture qui s'épuise en tête, sur toute la
 * largeur, sans chiffre : ses petites cards de zone, centrées, suffisent.
 * Elle n'a pas de clic propre par zone (RG5) : un clic n'importe où dans
 * l'alerte ouvre le Planning. Dessous, conflits et à clôturer côte à côte.
 */
export function AlertesTableauDeBord({
    alertes,
    onOuvrirConflits,
    onOuvrirCouverture,
    onOuvrirACloturer,
}: AlertesTableauDeBordProps) {
    const { conflits, couverture, aCloturer } = alertes;

    // Rien n'est calculé ici : seulement la décision d'afficher ou non
    if (conflits === 0 && couverture.length === 0 && aCloturer === 0) {
        return <p className={styles.rien}>Rien à traiter</p>;
    }

    return (
        <div className={styles.grille}>
            {couverture.length > 0 && (
                <CarteTableauDeBord
                    icone={<CalendarClock />}
                    titre="Couverture qui s'épuise"
                    onClick={onOuvrirCouverture}
                    pleineLargeur
                >
                    {/* Zones déjà triées par l'API (RG5). Un <span>, comme
                        tout ce qu'une card cliquable contient */}
                    <span className={styles.zones}>
                        {couverture.map((z) => (
                            <CarteTableauDeBord
                                key={z.id}
                                petite
                                icone={
                                    <PastilleCouleur
                                        hex={hexDeCouleur(z.couleur)}
                                    />
                                }
                                titre={z.nom}
                                sousTexte={
                                    z.couverteJusquau
                                        ? `couverte jusqu'au ${formaterJourCourt(z.couverteJusquau)}`
                                        : 'plus aucun créneau'
                                }
                            />
                        ))}
                    </span>
                </CarteTableauDeBord>
            )}

            {conflits > 0 && (
                <CarteTableauDeBord
                    icone={<AlertTriangle />}
                    titre="Interventions en conflit"
                    chiffre={conflits}
                    onClick={onOuvrirConflits}
                />
            )}

            {aCloturer > 0 && (
                <CarteTableauDeBord
                    icone={<ClipboardCheck />}
                    titre="Interventions à clôturer"
                    chiffre={aCloturer}
                    onClick={onOuvrirACloturer}
                />
            )}
        </div>
    );
}
