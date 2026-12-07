import { useState } from 'react';
import type { ValeursSaisie } from '../components/planning/SaisiePlanification/SaisiePlanification';
import type { Periode } from '../types/planning.types';
import {
    erreurSaisieModele,
    erreurSaisiePlanification,
} from '../utils/blocsHoraires';
import { messageResultat } from '../utils/messagePlanification';
import { useEnregistrerModele } from './useEnregistrerModele';
import { useGenererCreneaux } from './useGenererCreneaux';

/**
 * Actions de l'écran de planification (« Planifier un technicien 2.0 »),
 * sorties de PlanificationForm pour qu'il ne fasse plus qu'afficher :
 * - « Modifier le modèle » : enregistre la saisie dans le modèle, sans
 *   confirmation (RG12) ;
 * - « Générer les créneaux » (US-03) : aperçu, puis génération directe si
 *   la période est vide, sinon fenêtre d'avertissement (RG10).
 *
 * Le formulaire garde ses champs (période, titre, zone, jours, blocs) et
 * les passe à chaque action : ce hook ne garde que l'état des actions
 * (envoi en cours, erreur, message de réussite).
 */
export function usePlanificationActions(
    technicienId: string,
    modeleId?: string,
) {
    const enregistrement = useEnregistrerModele(technicienId, modeleId);
    const generation = useGenererCreneaux(technicienId);
    const isSubmitting = enregistrement.isSubmitting || generation.isSubmitting;
    const error = enregistrement.error ?? generation.error;
    // Message affiché après une action réussie : l'admin reste sur l'écran
    // (« Le modèle est modifié. » ; « Créneaux générés »)
    const [confirmation, setConfirmation] = useState<string | null>(null);

    // Toute nouvelle saisie ou action efface les messages de la précédente
    const reinitialiserMessages = () => {
        setConfirmation(null);
        enregistrement.setError(null);
        generation.setError(null);
    };

    const modifierModele = async (intitule: string, valeurs: ValeursSaisie) => {
        reinitialiserMessages();
        // Saisie incomplète : message tout de suite, sans requête
        const manque = erreurSaisieModele({ intitule, ...valeurs });
        if (manque) {
            enregistrement.setError(manque);
            return;
        }
        // Mêmes validations et même route qu'une modification ordinaire
        // (CA16 de « Modifier un modèle »)
        const ok = await enregistrement.enregistrer({
            intitule: intitule.trim(),
            ...valeurs,
        });
        if (ok) setConfirmation('Le modèle est modifié.');
    };

    const generer = async (periode: Periode, valeurs: ValeursSaisie) => {
        reinitialiserMessages();
        const saisie = { ...periode, ...valeurs };
        const manque = erreurSaisiePlanification(saisie);
        if (manque) {
            generation.setError(manque);
            return;
        }
        // Résultat seulement si la génération a eu lieu tout de suite ;
        // sinon la fenêtre d'avertissement s'ouvre (generation.avertissement)
        const resultat = await generation.demander(saisie);
        if (resultat) setConfirmation(messageResultat(resultat));
    };

    // « Réinitialiser et générer » dans la fenêtre ; une erreur y reste
    const confirmerGeneration = async () => {
        const resultat = await generation.confirmer();
        setConfirmation(messageResultat(resultat));
    };

    return {
        isSubmitting,
        error,
        confirmation,
        reinitialiserMessages,
        modifierModele,
        generer,
        confirmerGeneration,
        // Fenêtre d'avertissement de la génération (RG10)
        avertissement: generation.avertissement,
        annulerGeneration: generation.annuler,
    };
}
