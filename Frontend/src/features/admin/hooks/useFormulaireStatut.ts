import { useCallback, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/useAsyncData';
import { adminInterventionsService } from '../services/adminInterventionsService';
import { useModifierStatut } from './useModifierStatut';
import { useStatutsPermis } from './useStatutsPermis';
import type {
    InterventionStatut,
    SaisiePaiement,
} from '../types/adminIntervention.types';

/** Les champs du paiement tels qu'ils se saisissent (texte des champs). */
export type PaiementSaisi = {
    montant: string;
    mode: string;
    dateEncaissement: string;
};

/**
 * Logique du formulaire « Modifier le statut » (cas d'utilisation « (Admin)
 * Modifier le statut d'une intervention 2.0 ») : choix du statut (US-01),
 * motif et enregistrement (US-04), confirmation d'une annulation (US-03),
 * paiement d'un passage en Réalisée (US-02). Le composant ne fait
 * qu'afficher. Appelé par le contenu du dialogue, monté à chaque ouverture.
 */
export function useFormulaireStatut(
    interventionId: string,
    onModifie: () => void,
    onStatutModifie: () => void,
) {
    const { statutsPermis, isLoading, error } =
        useStatutsPermis(interventionId);
    const { enregistrer, isEnvoi, erreur } = useModifierStatut(interventionId);

    // '' = aucun statut choisi : l'option d'invite est sélectionnée
    const [choix, setChoix] = useState<InterventionStatut | ''>('');
    const [motif, setMotif] = useState('');
    // Paiement modifié par l'admin ; null tant qu'il n'a rien touché : les
    // valeurs préremplies s'affichent (calculées au rendu, jamais recopiées)
    const [paiementModifie, setPaiementModifie] =
        useState<PaiementSaisi | null>(null);
    // Le statut a changé entre-temps : les choix proposés sont périmés
    const [perime, setPerime] = useState(false);
    // Annulée : demande de confirmation affichée (US-03, CA02)
    const [confirmation, setConfirmation] = useState(false);

    // Le statut choisi et ses exigences, calculés au rendu
    const permis = statutsPermis?.statuts.find((s) => s.statut === choix);
    const estAnnulation = permis?.statut === 'Annulee';
    const paiementRequis = !!permis?.paiementRequis;

    // Valeurs préremplies, chargées seulement quand Réalisée est choisie
    const chargerSaisie = useCallback(
        () => adminInterventionsService.getSaisiePaiement(interventionId),
        [interventionId],
    );
    const saisie = useAsyncData<SaisiePaiement | null>(
        chargerSaisie,
        null,
        'Impossible de charger le paiement.',
        { enabled: paiementRequis },
    );
    const paiement: PaiementSaisi | null =
        paiementModifie ??
        (saisie.data && {
            montant: String(saisie.data.montant),
            mode: saisie.data.mode ?? '',
            dateEncaissement: saisie.data.dateEncaissement,
        });

    const motifManquant = !!permis?.motifObligatoire && motif.trim() === '';
    // RG5 : montant renseigné et positif ou nul, mode et date choisis ; le
    // serveur revérifie tout (date future comprise)
    const paiementIncomplet =
        paiementRequis &&
        (!paiement ||
            paiement.montant.trim() === '' ||
            Number(paiement.montant) < 0 ||
            paiement.mode === '' ||
            paiement.dateEncaissement === '');
    const peutEnregistrer =
        !!permis && !motifManquant && !paiementIncomplet && !isEnvoi && !perime;

    // Envoi au serveur, après confirmation pour une annulation
    const envoyer = async () => {
        if (!statutsPermis || !permis || !peutEnregistrer) return;
        const issue = await enregistrer({
            // Le statut vu à l'ouverture : le serveur refuse s'il a changé
            statutAttendu: statutsPermis.statutActuel,
            nouveauStatut: permis.statut,
            motif: motif.trim() || undefined,
            paiement:
                paiementRequis && paiement
                    ? {
                          montant: Number(paiement.montant),
                          mode: paiement.mode,
                          dateEncaissement: paiement.dateEncaissement,
                      }
                    : undefined,
        });
        if (issue === 'ok') onModifie();
        if (issue === 'statut-modifie') {
            setPerime(true);
            setConfirmation(false);
            onStatutModifie();
        }
    };

    const soumettre = () => {
        if (!peutEnregistrer) return;
        // Annulée : d'abord la confirmation, dans le même dialogue ; rien
        // n'est envoyé tant que l'admin n'a pas confirmé (US-03, CA03)
        if (estAnnulation) setConfirmation(true);
        else void envoyer();
    };

    return {
        statutsPermis,
        isLoading,
        error,
        choix,
        // Le statut choisi est retrouvé dans la liste de l'API : typé sans
        // transtypage, et forcément permis
        choisir: (valeur: string) =>
            setChoix(
                statutsPermis?.statuts.find((s) => s.statut === valeur)
                    ?.statut ?? '',
            ),
        permis,
        motif,
        setMotif,
        paiementRequis,
        paiement,
        setPaiement: setPaiementModifie,
        modesPaiement: saisie.data?.modesPaiement ?? [],
        erreurSaisie: saisie.error,
        // Champs désactivés : choix périmés, ou confirmation en cours
        fige: perime || confirmation,
        confirmation,
        renoncer: () => setConfirmation(false),
        envoyer,
        soumettre,
        peutEnregistrer,
        isEnvoi,
        erreur,
    };
}
