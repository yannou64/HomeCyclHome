import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { Form } from '../../../../shared/components/Form/Form';
import { useMettreEnConflit } from '../../hooks/useMettreEnConflit';
import type { ActionTechnicien } from '../../types/technicienIntervention.types';
import styles from './ExplicationsAction.module.scss';

// RG3 : même limite que le DTO du backend, qui la revérifie (CA09)
const MOTIF_MAX = 500;

// RG4 : seul le libellé du bouton change selon l'action ; l'avertissement
// « irréversible » n'existe que pour l'annulation
const LIBELLES: Record<
    ActionTechnicien,
    { sousTitre: string; bouton: string }
> = {
    annulation: {
        sousTitre: 'Annuler l’intervention',
        bouton: 'Confirmer l’annulation',
    },
    signalement: {
        sousTitre: 'Signaler un problème',
        bouton: 'Envoyer le signalement',
    },
};

interface ExplicationsActionProps {
    interventionId: string;
    action: ActionTechnicien;
    onRetour: () => void; // retour à la fiche, rien n'est envoyé (RG6)
}

/**
 * Écran « Explications » (US-01 « Expliquer l'annulation ou le problème
 * 2.0 »), le même pour les deux actions (CA04). Affiché à la place de la
 * fiche, comme la déclaration. Il tient lieu de confirmation : le bouton
 * principal envoie directement, sans second dialogue (RG6).
 */
export function ExplicationsAction({
    interventionId,
    action,
    onRetour,
}: ExplicationsActionProps) {
    const navigate = useNavigate();
    const { envoyer, isLoading, error } = useMettreEnConflit(interventionId);
    const [motif, setMotif] = useState('');
    // Refus à l'écran d'un motif vide (CA08) ; le serveur le refuse aussi
    const [motifVide, setMotifVide] = useState(false);
    const libelles = LIBELLES[action];

    const confirmer = async () => {
        // Fait seulement d'espaces = vide (écart du 08/12/2026)
        if (motif.trim() === '') {
            setMotifVide(true);
            return;
        }
        const r = await envoyer({ action, motif });
        // RG11 : retour à la liste, qui affiche le message de succès
        if (r.type === 'transmise') {
            navigate('/technicien', {
                replace: true,
                state: {
                    message: 'Transmis à l’administrateur',
                    succes: true,
                },
            });
        }
        // Plus planifiée entre-temps : retour à la liste avec le refus
        if (r.type === 'plusPlanifiee') {
            navigate('/technicien', {
                replace: true,
                state: { message: r.message },
            });
        }
    };

    return (
        <section className={styles.ecran} aria-labelledby="titre-explications">
            <header>
                <h1 id="titre-explications" className={styles.titre}>
                    Explications
                </h1>
                <p className={styles.sousTitre}>{libelles.sousTitre}</p>
            </header>

            {/* RG5 : phrase d'aide */}
            <p className={styles.aide}>
                L’administrateur sera prévenu et décidera de la suite.
            </p>

            {/* RG4, CA05 : avertissement de l'annulation seulement */}
            {action === 'annulation' && (
                <p className={styles.avertissement}>
                    Cette annulation est irréversible : les créneaux de
                    l’intervention seront supprimés.
                </p>
            )}

            <Form onSubmit={confirmer} className={styles.formulaire}>
                <div className={styles.field}>
                    <label htmlFor="motif" className={styles.label}>
                        Motif
                    </label>
                    {/* CA09 : la saisie s'arrête à 500 caractères */}
                    <textarea
                        id="motif"
                        rows={5}
                        maxLength={MOTIF_MAX}
                        className={styles.input}
                        value={motif}
                        onChange={(e) => {
                            setMotif(e.target.value);
                            setMotifVide(false);
                        }}
                        aria-describedby="compteur-motif"
                    />
                    {/* CA09 : compteur */}
                    <span id="compteur-motif" className={styles.compteur}>
                        {motif.length} / {MOTIF_MAX}
                    </span>
                </div>

                {(motifVide || error) && (
                    <p className={styles.error} role="alert">
                        {motifVide ? 'Le motif est obligatoire.' : error}
                    </p>
                )}

                {/* Règle « Boutons d'un écran mobile » : le bouton principal
                    en premier, « Retour » dessous. « Retour » renonce (RG6) ;
                    pas « Annuler » : l'action principale peut être une
                    annulation (règles d'interface) */}
                <div className={styles.actions}>
                    <CTAButton type="submit" isLoading={isLoading}>
                        {libelles.bouton}
                    </CTAButton>
                    <button
                        type="button"
                        className={styles.retour}
                        onClick={onRetour}
                        disabled={isLoading}
                    >
                        Retour
                    </button>
                </div>
            </Form>
        </section>
    );
}
