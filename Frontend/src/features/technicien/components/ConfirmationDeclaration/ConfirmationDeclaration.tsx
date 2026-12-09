import { useNavigate } from 'react-router-dom';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '../../../../shared/components/ui/dialog';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { useDeclarerIntervention } from '../../hooks/useDeclarerIntervention';
import type { DeclarationPayload } from '../../types/technicienIntervention.types';
import { prixEnEuros } from '../../utils/formatInterventionTechnicien';
import styles from './ConfirmationDeclaration.module.scss';

// Socle des composants shadcn (positionnement et fond du Dialog), sans le
// preflight Tailwind réservé à l'admin
import '../../../../app/styles/shadcn.css';

interface ConfirmationDeclarationProps {
    interventionId: string;
    saisie: DeclarationPayload | null; // saisie vérifiée ; null : fermé
    onRenoncer: () => void; // retour à la saisie, rien n'est envoyé
}

/**
 * Confirmation courte de la déclaration, dans une fenêtre de dialogue
 * (US-02 « Confirmer la déclaration 2.0 », choix de Yannick du 09/12/2026).
 * Elle récapitule le montant et le mode (RG7) : une fois déclarée,
 * l'intervention quitte la liste et ne se corrige plus. Renoncer ferme le
 * dialogue sans appeler le serveur. Confirmée, la déclaration renvoie à la
 * liste avec « Intervention déclarée » (RG9).
 */
export function ConfirmationDeclaration({
    interventionId,
    saisie,
    onRenoncer,
}: ConfirmationDeclarationProps) {
    const { declarer, isLoading, error } =
        useDeclarerIntervention(interventionId);
    const navigate = useNavigate();

    const confirmer = async () => {
        if (!saisie) return;
        const r = await declarer(saisie);
        // RG9 : retour à la liste, d'où l'intervention a disparu
        if (r.type === 'declaree') {
            navigate('/technicien', {
                replace: true,
                state: { message: 'Intervention déclarée', succes: true },
            });
        }
        // CA06 : mise en conflit entre-temps, même retour que la fiche
        if (r.type === 'plusPlanifiee') {
            navigate('/technicien', {
                replace: true,
                state: { message: r.message },
            });
        }
    };

    return (
        <Dialog
            open={saisie !== null}
            // Fermer par la croix, Échap ou un clic à côté = renoncer,
            // sauf pendant l'envoi
            onOpenChange={(ouvert) => {
                if (!ouvert && !isLoading) onRenoncer();
            }}
        >
            <DialogContent className={styles.dialogue}>
                <DialogHeader>
                    <DialogTitle className={styles.titre}>
                        Confirmer la déclaration
                    </DialogTitle>
                    <DialogDescription className={styles.avertissement}>
                        Une fois déclarée, l&apos;intervention quitte votre
                        liste : vous ne pourrez plus la corriger.
                    </DialogDescription>
                </DialogHeader>

                {/* RG7 : le récapitulatif, montant et mode (libellés de
                    lecture : 16 px, couleur des libellés) */}
                {saisie && (
                    <dl className={styles.recap}>
                        <div>
                            <dt>Montant encaissé</dt>
                            <dd>{prixEnEuros(saisie.montant ?? 0)}</dd>
                        </div>
                        <div>
                            <dt>Mode de paiement</dt>
                            <dd>{saisie.mode}</dd>
                        </div>
                    </dl>
                )}

                {error && (
                    <p className={styles.error} role="alert">
                        {error}
                    </p>
                )}

                {/* « Annuler » abandonne : bouton secondaire, juste à gauche
                    du bouton principal (règles d'interface) */}
                <div className={styles.actions}>
                    <button
                        type="button"
                        className={styles.annuler}
                        onClick={onRenoncer}
                        disabled={isLoading}
                    >
                        Annuler
                    </button>
                    <CTAButton
                        isLoading={isLoading}
                        onClick={() => void confirmer()}
                    >
                        Confirmer la déclaration
                    </CTAButton>
                </div>
            </DialogContent>
        </Dialog>
    );
}
