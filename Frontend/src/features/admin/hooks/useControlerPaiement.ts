import { useCallback, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import {
    getApiErrorCode,
    getApiErrorMessage,
} from '../../../shared/utils/apiError';
import { adminInterventionsService } from '../services/adminInterventionsService';
import type { PaiementSaisi } from './useFormulaireStatut';
import type { SaisiePaiement } from '../types/adminIntervention.types';

// Refus qui viennent d'un état changé depuis l'ouverture de la fiche : elle
// doit être relue, et le formulaire ne sert plus (RG5, RG13)
const CODES_PERIMES = [
    'INTERVENTION_MODIFIEE',
    'CLOTUREE',
    'PAIEMENT_NON_MODIFIABLE',
];

// Montants comparés au centime, en entiers : « 59 » et « 59,00 » sont égaux
const centimes = (euros: number) => Math.round(euros * 100);

/**
 * Logique du dialogue « Contrôler le paiement » (cas d'utilisation « (Admin)
 * Contrôler le paiement et clôturer une intervention 2.0 », US-01) : le
 * paiement existant, à corriger puis enregistrer. La clôture est un geste
 * distinct, sur la fiche (écart E1 du 15/12/2026). Le composant ne fait
 * qu'afficher. Appelé par le contenu du dialogue, monté à chaque ouverture.
 */
export function useControlerPaiement(
    interventionId: string,
    prixFige: number, // le prix de la prestation, lu sur la fiche
    onEnregistre: () => void, // la fiche se recharge, le dialogue se ferme
    onPerime: () => void, // changé entre-temps : la fiche se recharge
) {
    // Paiement existant et modes de paiement : la même lecture que la
    // saisie d'un passage en Réalisée (le paiement existant y est repris)
    const chargerSaisie = useCallback(
        () => adminInterventionsService.getSaisiePaiement(interventionId),
        [interventionId],
    );
    const saisie = useAsyncData<SaisiePaiement | null>(
        chargerSaisie,
        null,
        'Impossible de charger le paiement.',
    );

    // Paiement modifié par l'admin ; null tant qu'il n'a rien touché : les
    // valeurs lues s'affichent (calculées au rendu, jamais recopiées)
    const [paiementModifie, setPaiementModifie] =
        useState<PaiementSaisi | null>(null);
    const [isEnvoi, setIsEnvoi] = useState(false);
    const [erreur, setErreur] = useState<string | null>(null);
    // L'état a changé entre-temps : le formulaire est figé
    const [perime, setPerime] = useState(false);

    const paiement: PaiementSaisi | null =
        paiementModifie ??
        (saisie.data && {
            montant: String(saisie.data.montant),
            mode: saisie.data.mode ?? '',
            dateEncaissement: saisie.data.dateEncaissement,
        });

    // Écart sur le montant saisi, pour l'affichage seulement : le marqueur
    // à côté du prix. À la clôture, le serveur le recalcule sur le montant
    // enregistré (RG8).
    const montant = Number(paiement?.montant.replace(',', '.'));
    const ecart =
        !!paiement &&
        paiement.montant.trim() !== '' &&
        Number.isFinite(montant) &&
        centimes(montant) !== centimes(prixFige);

    // RG4 : montant renseigné, positif ou nul, mode et date choisis. Le
    // serveur revérifie tout.
    const incomplet =
        !paiement ||
        paiement.montant.trim() === '' ||
        !Number.isFinite(montant) ||
        montant < 0 ||
        paiement.mode === '' ||
        paiement.dateEncaissement === '';
    const peutEnregistrer = !incomplet && !isEnvoi && !perime;

    // Action déclenchée par l'admin : état local modifié ici
    const enregistrer = async () => {
        if (!paiement || !peutEnregistrer) return;
        setIsEnvoi(true);
        setErreur(null);
        try {
            await adminInterventionsService.controlerPaiement(interventionId, {
                paiement: {
                    montant,
                    mode: paiement.mode,
                    dateEncaissement: paiement.dateEncaissement,
                },
            });
            onEnregistre();
        } catch (err) {
            setErreur(
                getApiErrorMessage(err, "Le paiement n'a pas été enregistré."),
            );
            const code = getApiErrorCode(err);
            if (code && CODES_PERIMES.includes(code)) {
                setPerime(true);
                onPerime();
            }
        } finally {
            setIsEnvoi(false);
        }
    };

    return {
        isLoading: saisie.isLoading,
        erreurSaisie: saisie.error,
        paiement,
        setPaiement: setPaiementModifie,
        modesPaiement: saisie.data?.modesPaiement ?? [],
        ecart,
        fige: perime || isEnvoi,
        peutEnregistrer,
        enregistrer,
        isEnvoi,
        erreur,
    };
}
