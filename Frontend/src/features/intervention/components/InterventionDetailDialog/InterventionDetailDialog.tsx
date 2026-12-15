import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../../../shared/components/ui/dialog';
import { useInterventionDetail } from '../../hooks/useInterventionDetail';
import { AnnulationIntervention } from '../AnnulationIntervention/AnnulationIntervention';
import { AjoutPhotos } from '../AjoutPhotos/AjoutPhotos';
import {
    STATUT_LABELS,
    formatAdresse,
    formatDate,
    formatPlage,
    formatPrix,
} from '../../utils/formatIntervention';
import styles from './InterventionDetailDialog.module.scss';

// Socle des composants shadcn (positionnement et fond du Dialog), sans le
// preflight Tailwind réservé à l'admin.
import '../../../../app/styles/shadcn.css';

interface InterventionDetailDialogProps {
    interventionId: string | null; // null : dialogue fermé
    onClose: () => void;
    onAnnulee: () => void; // annulation faite : la liste se recharge
}

/**
 * Détail d'une intervention du client (US-01, CA11). Le contenu vit dans un
 * sous-composant de DialogContent : Radix le démonte à la fermeture, le
 * détail est rechargé à chaque ouverture.
 */
export function InterventionDetailDialog({
    interventionId,
    onClose,
    onAnnulee,
}: InterventionDetailDialogProps) {
    return (
        <Dialog
            open={interventionId !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <DialogContent className={styles.dialogContent}>
                {interventionId && (
                    <ContenuDetail
                        id={interventionId}
                        onAnnulee={() => {
                            onAnnulee();
                            onClose();
                        }}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function ContenuDetail({
    id,
    onAnnulee,
}: {
    id: string;
    onAnnulee: () => void;
}) {
    const { detail, isLoading, error, reload } = useInterventionDetail(id);
    // État remonté d'AnnulationIntervention : en confirmation, la vue de
    // confirmation remplace tout le détail (règle « Confirmer depuis un
    // dialogue »). Repart à false à chaque ouverture : le contenu du dialogue
    // est démonté à la fermeture.
    const [enConfirmation, setEnConfirmation] = useState(false);

    if (isLoading) return <p className={styles.message}>Chargement…</p>;
    if (error || !detail) {
        return <p className={styles.error}>{error ?? 'Introuvable.'}</p>;
    }

    // Le bouton n'existe que si le serveur accepterait l'annulation (RG5) :
    // une seule définition, réutilisée dans les deux vues
    const annulation = detail.annulable && (
        <AnnulationIntervention
            interventionId={detail.id}
            debut={detail.debut}
            enConfirmation={enConfirmation}
            onDemander={() => setEnConfirmation(true)}
            onRetour={() => setEnConfirmation(false)}
            onAnnulee={onAnnulee}
        />
    );
    if (enConfirmation) return annulation;

    const lignes: [string, string][] = [
        ['Horaire', formatPlage(detail)],
        ['Forfait', `${detail.forfait} · ${formatPrix(detail.prix)}`],
        ['Technicien', detail.technicienPrenom],
        ['Vélo', detail.cycle],
        ['Adresse', formatAdresse(detail.adresse)],
    ];

    return (
        <>
            <DialogHeader>
                <DialogTitle className={styles.title}>
                    Intervention du {formatDate(detail.debut)}
                </DialogTitle>
                {/* Le statut, sous le titre et aligné sur lui (centré sur
                    mobile, à gauche ensuite) : la pastille est en ligne dans
                    un paragraphe, qui suit l'alignement du texte de l'en-tête */}
                <p className={styles.statutLigne}>
                    <span
                        className={`${styles.statut} ${detail.statut === 'AReconfirmer' ? styles.statutAReconfirmer : ''}`}
                    >
                        {STATUT_LABELS[detail.statut]}
                    </span>
                </p>
            </DialogHeader>

            <dl className={styles.infos}>
                {lignes.map(([label, valeur]) => (
                    <div key={label} className={styles.row}>
                        <dt className={styles.label}>{label}</dt>
                        <dd className={styles.value}>{valeur}</dd>
                    </div>
                ))}
            </dl>

            {/* RG11 : seulement ce que le client a joint lui-même */}
            <section className={styles.section}>
                <h3 className={styles.sectionTitle}>Votre commentaire</h3>
                <p className={styles.value}>
                    {detail.commentaire ?? 'Aucun commentaire.'}
                </p>
            </section>

            <section className={styles.section}>
                <h3 className={styles.sectionTitle}>Vos photos</h3>
                {detail.photos.length === 0 ? (
                    <p className={styles.message}>Aucune photo.</p>
                ) : (
                    <div className={styles.photos}>
                        {detail.photos.map((p) => (
                            <a
                                key={p.id}
                                href={p.url}
                                target="_blank"
                                rel="noreferrer"
                            >
                                <img
                                    src={p.url}
                                    alt="Photo de votre vélo"
                                    className={styles.photo}
                                />
                            </a>
                        ))}
                    </div>
                )}
                {/* US-02 : seulement tant que l'intervention est Planifiée */}
                {detail.statut === 'Planifiee' && (
                    <AjoutPhotos
                        interventionId={detail.id}
                        nbPhotos={detail.photos.length}
                        onAjoutees={reload}
                    />
                )}
            </section>

            {/* US-03 : jamais pour une intervention commencée (RG5) */}
            {annulation}
            {/* RG5 : une Planifiée que le serveur refuse d'annuler a
                forcément commencé (seul refus possible pour ce statut, voir
                motifDeRefus côté backend). À la place du bouton, on invite
                le client à contacter l'entreprise (choix de Yannick du
                07/12/2026). Aucun calcul d'heure ici : `annulable` vient du
                serveur. */}
            {detail.statut === 'Planifiee' && !detail.annulable && (
                <p className={styles.contacter} role="note">
                    Cette intervention a déjà commencé : pour l&apos;annuler,
                    merci de contacter l&apos;entreprise.
                </p>
            )}
        </>
    );
}
