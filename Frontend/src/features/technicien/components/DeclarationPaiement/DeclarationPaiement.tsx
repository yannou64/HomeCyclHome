import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useDeclarationPaiement } from '../../hooks/useDeclarationPaiement';
import type { DeclarationPayload } from '../../types/technicienIntervention.types';
import {
    heureCourte,
    jourLong,
} from '../../utils/formatInterventionTechnicien';
import { FormulairePaiement } from '../FormulairePaiement/FormulairePaiement';
import { ConfirmationDeclaration } from '../ConfirmationDeclaration/ConfirmationDeclaration';
import styles from './DeclarationPaiement.module.scss';

interface DeclarationPaiementProps {
    interventionId: string;
    debut: string; // instant ISO, rappelé sous le titre
    fin: string;
    onAnnuler: () => void; // retour à la fiche, rien n'est envoyé
}

/**
 * Écran « Déclarer le paiement » (US-01 « Saisir le paiement de
 * l'intervention 2.0 », wireframe « intervention 2.0 »). Affiché à la place
 * de la fiche, sans défilement (choix de Yannick du 09/12/2026). Charge le
 * prix et les modes, puis attend que le prix soit connu pour monter le
 * formulaire, qui se préremplit avec lui. Une saisie vérifiée par le
 * serveur ouvre la confirmation courte (US-02).
 */
export function DeclarationPaiement({
    interventionId,
    debut,
    fin,
    onAnnuler,
}: DeclarationPaiementProps) {
    const declaration = useDeclarationPaiement(interventionId);
    const { chargement } = declaration;
    // Navigation après une action (la vérification), et non au rendu
    const navigate = useNavigate();
    // La saisie vérifiée, en attente de confirmation ; null : dialogue fermé.
    // Le formulaire reste monté dessous : renoncer y revient tel quel.
    const [aConfirmer, setAConfirmer] = useState<DeclarationPayload | null>(
        null,
    );

    // Mise en conflit entre-temps : retour à la liste, avec le message
    if (chargement?.type === 'plusPlanifiee') {
        return (
            <Navigate
                to="/technicien"
                replace
                state={{ message: chargement.message }}
            />
        );
    }

    return (
        <section className={styles.ecran} aria-labelledby="titre-paiement">
            <header>
                <h1 id="titre-paiement" className={styles.titre}>
                    Déclarer le paiement
                </h1>
                <p className={styles.quand}>
                    {jourLong(debut)} · {heureCourte(debut)} –{' '}
                    {heureCourte(fin)}
                </p>
            </header>

            {declaration.isLoading || !chargement ? (
                <>
                    <p
                        className={
                            declaration.loadError
                                ? styles.error
                                : styles.message
                        }
                    >
                        {declaration.loadError ?? 'Chargement…'}
                    </p>
                    <div className={styles.actions}>
                        <button
                            type="button"
                            className={styles.annuler}
                            onClick={onAnnuler}
                        >
                            Annuler
                        </button>
                    </div>
                </>
            ) : (
                <FormulairePaiement
                    saisie={chargement.saisie}
                    erreur={declaration.error}
                    isVerifying={declaration.isVerifying}
                    onAnnuler={onAnnuler}
                    onValider={async (payload) => {
                        const r = await declaration.verifier(payload);
                        if (r.type === 'valide') setAConfirmer(payload);
                        // « plus planifiée » à la vérification : même retour
                        // à la liste qu'au chargement
                        if (r.type === 'plusPlanifiee') {
                            navigate('/technicien', {
                                replace: true,
                                state: { message: r.message },
                            });
                        }
                    }}
                />
            )}

            <ConfirmationDeclaration
                interventionId={interventionId}
                saisie={aConfirmer}
                onRenoncer={() => setAConfirmer(null)}
            />
        </section>
    );
}
