import { useState } from 'react';
import type { ActionFiche } from '../../../types/adminIntervention.types';
import { FicheActions } from '../FicheActions/FicheActions';
import { ControlerPaiementDialog } from '../ControlerPaiementDialog/ControlerPaiementDialog';
import { RouvrirClotureDialog } from '../RouvrirClotureDialog/RouvrirClotureDialog';

interface FicheClotureProps {
    interventionId: string;
    prixFige: number;
    // « cloturer » ou « decocher-cloture », décidées par l'API (RG12)
    actions: ActionFiche[];
    onRecharger: () => void; // relit la fiche après une écriture
}

/**
 * Actions de clôture en bas de la fiche (cas d'utilisation « (Admin)
 * Contrôler le paiement et clôturer une intervention 2.0 ») : le bouton
 * que l'API permet et le dialogue qu'il ouvre. « Contrôler le paiement »
 * pour une Réalisée non clôturée (US-01, US-02), « Décocher la clôture »
 * pour une clôturée (US-03).
 */
export function FicheCloture({
    interventionId,
    prixFige,
    actions,
    onRecharger,
}: FicheClotureProps) {
    // Dialogue ouvert : état d'un geste de l'admin, modifié au clic
    const [ouvert, setOuvert] = useState<
        'cloturer' | 'decocher-cloture' | null
    >(null);
    const fermer = () => setOuvert(null);
    // Écriture réussie : on ferme, la fiche relue montre le paiement, la
    // clôture et la trace à jour
    const termine = () => {
        fermer();
        onRecharger();
    };

    return (
        <>
            <FicheActions
                actions={actions}
                secondaire
                onAction={(a) =>
                    (a === 'cloturer' || a === 'decocher-cloture') &&
                    setOuvert(a)
                }
            />

            <ControlerPaiementDialog
                isOpen={ouvert === 'cloturer'}
                onClose={fermer}
                interventionId={interventionId}
                prixFige={prixFige}
                onEnregistre={termine}
                // Changé entre-temps : la fiche se recharge, le dialogue
                // reste ouvert avec le message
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
