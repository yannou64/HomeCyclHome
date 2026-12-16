import { useState } from 'react';
import type { ActionFiche } from '../../../types/adminIntervention.types';
import { useCloturerIntervention } from '../../../hooks/useCloturerIntervention';
import { ControlerPaiementDialog } from '../ControlerPaiementDialog/ControlerPaiementDialog';
import { JustifierEcartDialog } from '../JustifierEcartDialog/JustifierEcartDialog';
import { RouvrirClotureDialog } from '../RouvrirClotureDialog/RouvrirClotureDialog';
import styles from './FicheCloture.module.scss';

interface FicheClotureProps {
    interventionId: string;
    prixFige: number;
    // Le montant enregistré diffère du prix figé, décidé par l'API (RG8) :
    // « Clôturer » ouvre alors la fenêtre de justification
    ecartMontant: boolean;
    // « cloturer » ou « decocher-cloture », décidées par l'API (RG12 de
    // « Superviser les interventions »)
    actions: ActionFiche[];
    onRecharger: () => void; // relit la fiche après une écriture
    onCloturee: () => void; // clôturée : retour à l'onglet Interventions
}

/**
 * Actions de clôture en bas à droite de la fiche (cas d'utilisation
 * « (Admin) Contrôler le paiement et clôturer une intervention 2.0 »),
 * selon l'option A choisie par Yannick le 16/12/2026 :
 * - Réalisée non clôturée : « Contrôler le paiement » ouvre le dialogue de
 *   correction (US-01) ; « Clôturer » (US-02) clôture directement sans
 *   écart (CA05), ou ouvre la fenêtre de justification (CA06). Clôturée,
 *   l'admin revient à l'onglet Interventions (CA19) ;
 * - clôturée : « Dé-clôturer », la seule action (US-03, CA02), ouvre la
 *   fenêtre de confirmation (CA03).
 */
export function FicheCloture({
    interventionId,
    prixFige,
    ecartMontant,
    actions,
    onRecharger,
    onCloturee,
}: FicheClotureProps) {
    // Dialogue ouvert : état d'un geste de l'admin, modifié au clic
    const [ouvert, setOuvert] = useState<
        'controle' | 'justification' | 'decocher-cloture' | null
    >(null);
    const fermer = () => setOuvert(null);
    // Écriture réussie : on ferme, la fiche relue montre le paiement, la
    // clôture et la trace à jour
    const termine = () => {
        fermer();
        onRecharger();
    };
    // Le clic direct sur « Clôturer », sans écart. Refusé parce que
    // l'intervention a changé : la fiche se recharge, et le prochain clic
    // suit son nouvel état (une fenêtre s'il y a désormais un écart).
    const direct = useCloturerIntervention(interventionId, onRecharger);

    const cloturable = actions.includes('cloturer');
    const rouvrable = actions.includes('decocher-cloture');
    if (!cloturable && !rouvrable) return null;

    // RG8 : un écart sur le montant enregistré doit être justifié
    const cliquerCloturer = () => {
        if (ecartMontant) {
            setOuvert('justification');
            return;
        }
        void direct.cloturer().then((ok) => ok && onCloturee());
    };

    return (
        <>
            {/* RG7 : en bas à droite ; « Clôturer », le bouton principal,
                le plus à droite */}
            <div className={styles.actions}>
                {cloturable && (
                    <>
                        <button
                            type="button"
                            className={styles.secondaire}
                            onClick={() => setOuvert('controle')}
                            disabled={direct.isEnvoi}
                        >
                            Contrôler le paiement
                        </button>
                        <button
                            type="button"
                            className={styles.principal}
                            onClick={cliquerCloturer}
                            disabled={direct.isEnvoi}
                        >
                            {direct.isEnvoi ? 'En cours…' : 'Clôturer'}
                        </button>
                    </>
                )}
                {rouvrable && (
                    <button
                        type="button"
                        className={styles.secondaire}
                        onClick={() => setOuvert('decocher-cloture')}
                    >
                        Dé-clôturer
                    </button>
                )}
            </div>

            {direct.erreur && (
                <p className={styles.error} role="alert">
                    {direct.erreur}
                </p>
            )}

            <ControlerPaiementDialog
                isOpen={ouvert === 'controle'}
                onClose={fermer}
                interventionId={interventionId}
                prixFige={prixFige}
                onEnregistre={termine}
                // Changé entre-temps : la fiche se recharge, le dialogue
                // reste ouvert avec le message
                onPerime={onRecharger}
            />

            <JustifierEcartDialog
                isOpen={ouvert === 'justification'}
                onClose={fermer}
                interventionId={interventionId}
                onCloturee={onCloturee}
                onPerime={onRecharger}
            />

            <RouvrirClotureDialog
                isOpen={ouvert === 'decocher-cloture'}
                onClose={fermer}
                interventionId={interventionId}
                onRouverte={termine}
            />
        </>
    );
}
