import {
    DialogHeader,
    DialogTitle,
} from '../../../../shared/components/ui/dialog';
import { useAnnulerIntervention } from '../../hooks/useAnnulerIntervention';
import { formatDate } from '../../utils/formatIntervention';
import styles from './AnnulationIntervention.module.scss';

interface AnnulationInterventionProps {
    interventionId: string;
    debut: string; // ISO 8601, pour le message de confirmation
    // Composant contrôlé : c'est le dialogue parent qui sait si l'on est en
    // train de confirmer, puisqu'il remplace alors tout son contenu
    enConfirmation: boolean;
    onDemander: () => void; // clic sur « Annuler l'intervention »
    onRetour: () => void; // renoncer : le parent réaffiche le détail
    onAnnulee: () => void;
}

/**
 * Annulation par le client (US-03), dans le dialogue de détail (CA07).
 *
 * - Hors confirmation : le bouton « Annuler l'intervention », en bas du
 *   détail.
 * - En confirmation : la vue de confirmation, qui **remplace** tout le
 *   contenu du dialogue (règle « Confirmer depuis un dialogue »). « Retour »
 *   rend le détail ; rien n'est envoyé au serveur.
 *
 * L'état « en confirmation » est remonté dans le parent (lifting state up) :
 * un enfant ne peut pas masquer les frères qui l'entourent, le parent si.
 * Rendu seulement pour une intervention que le serveur déclare annulable
 * (RG5).
 */
export function AnnulationIntervention({
    interventionId,
    debut,
    enConfirmation,
    onDemander,
    onRetour,
    onAnnulee,
}: AnnulationInterventionProps) {
    const { annuler, isLoading, error } =
        useAnnulerIntervention(interventionId);

    const confirmer = async () => {
        if (await annuler()) onAnnulee();
    };

    if (!enConfirmation) {
        return (
            <div className={styles.demandeZone}>
                <button className={styles.demande} onClick={onDemander}>
                    Annuler l&apos;intervention
                </button>
            </div>
        );
    }

    return (
        <>
            {/* Le titre du détail a disparu avec lui : la confirmation a le
                sien (un dialogue doit toujours avoir un titre accessible) */}
            <DialogHeader>
                <DialogTitle className={styles.titre}>
                    Annuler l&apos;intervention
                </DialogTitle>
            </DialogHeader>

            <p className={styles.message} role="alert">
                Intervention du <strong>{formatDate(debut)}</strong>. Cette
                action est <strong>irréversible</strong> : le créneau sera
                libéré.
            </p>
            {error && <p className={styles.error}>{error}</p>}

            {/* Règle « Dialogue » : côte à côte, même largeur. L'action
                principale est elle-même une annulation : le renoncement
                s'appelle « Retour » (règles d'interface) */}
            <div className={styles.actions}>
                <button
                    className={styles.retour}
                    onClick={onRetour}
                    disabled={isLoading}
                >
                    Retour
                </button>
                <button
                    className={styles.confirmer}
                    onClick={() => void confirmer()}
                    disabled={isLoading}
                >
                    {isLoading ? 'Annulation…' : 'Confirmer l’annulation'}
                </button>
            </div>
        </>
    );
}
