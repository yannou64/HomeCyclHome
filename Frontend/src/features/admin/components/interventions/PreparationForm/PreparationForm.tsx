import { useState } from 'react';
import { usePreparationIntervention } from '../../../hooks/usePreparationIntervention';
import type {
    ClientCreation,
    DemandeVerifiee,
    PreremplissageCreation,
} from '../../../types/creationIntervention.types';
import { RechercheClient } from '../RechercheClient/RechercheClient';
import { ClientChoisi } from '../ClientChoisi/ClientChoisi';
import {
    ChoixDemande,
    type ValeursDemande,
} from '../ChoixDemande/ChoixDemande';
import { libellesDemande } from '../../../utils/libellesCreation';
import { EtapeTunnel } from '../../../../../shared/components/EtapeTunnel/EtapeTunnel';
import styles from './PreparationForm.module.scss';

interface PreparationFormProps {
    // Valeurs reprises d'un conflit (RG3), ou null : formulaire vide (CA05)
    preremplissage: PreremplissageCreation | null;
    // Quitter la création : « Annuler », et « ← Retour » à cette 1re étape
    onAnnuler: () => void;
    // La demande est vérifiée par le serveur : l'horaire peut s'ouvrir
    onDemandeVerifiee: (demande: DemandeVerifiee) => void;
    // La demande a changé après sa vérification : l'horaire se referme
    onDemandeModifiee: () => void;
}

/**
 * Préparation de l'intervention (US-01 « Préparer une intervention pour un
 * client 2.0 ») : le client, puis l'adresse, le cycle, le forfait et le
 * commentaire. Les valeurs initiales sont lues une fois, au montage : le
 * parent ne rend ce formulaire qu'une fois le préremplissage chargé. Il le
 * garde ensuite monté (caché) pendant les étapes suivantes : la saisie est
 * conservée si l'admin revient à la demande.
 */
export function PreparationForm({
    preremplissage,
    onAnnuler,
    onDemandeVerifiee,
    onDemandeModifiee,
}: PreparationFormProps) {
    // Depuis un conflit, le client n'est pas modifiable (CA03)
    const clientVerrouille = preremplissage !== null;
    const [client, setClient] = useState<ClientCreation | null>(
        () => preremplissage?.client ?? null,
    );
    // Une valeur devenue invalide arrive à null : le champ reste vide (CA04)
    const [valeurs, setValeurs] = useState<ValeursDemande>(() => ({
        adresseId: preremplissage?.adresseId ?? '',
        cycleId: preremplissage?.cycleId ?? '',
        forfaitId: preremplissage?.forfaitId ?? '',
        commentaire: preremplissage?.commentaireClient ?? '',
    }));

    const p = usePreparationIntervention(client?.id ?? null);

    // Un autre client : ses adresses et ses cycles ne sont plus les mêmes
    const choisirClient = (c: ClientCreation | null) => {
        setClient(c);
        setValeurs((v) => ({ ...v, adresseId: '', cycleId: '' }));
        onDemandeModifiee();
        p.effacerErreurVerification();
    };
    // Toute modification de la demande impose de la revérifier
    const modifierValeurs = (v: ValeursDemande) => {
        setValeurs(v);
        onDemandeModifiee();
        p.effacerErreurVerification();
    };

    // CA15 : sans adresse, cycle ou forfait, l'horaire reste fermé. Un client
    // sans adresse ou sans cycle n'a pas de liste, donc pas de choix (CA12).
    const complet =
        client !== null &&
        valeurs.adresseId !== '' &&
        valeurs.cycleId !== '' &&
        valeurs.forfaitId !== '';

    const passerALHoraire = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!complet) return;
        const demande = {
            clientId: client.id,
            adresseId: valeurs.adresseId,
            cycleId: valeurs.cycleId,
            forfaitId: valeurs.forfaitId,
        };
        if (await p.verifier(demande)) {
            onDemandeVerifiee({
                ...demande,
                commentaire: valeurs.commentaire,
                // Lus dans les listes affichées, pour le récapitulatif
                libelles: libellesDemande(
                    client,
                    p.donnees,
                    p.forfaits,
                    valeurs,
                ),
            });
        }
    };

    // Le <form> est en « display: contents » : la card d'EtapeTunnel est
    // l'enfant direct du parent, comme dans le tunnel du client
    return (
        <form onSubmit={passerALHoraire} className={styles.form}>
            <EtapeTunnel
                variante="admin"
                titre="Nouvelle intervention"
                onRetour={onAnnuler}
                actions={
                    <>
                        <button
                            type="button"
                            className={styles.boutonSecondaire}
                            onClick={onAnnuler}
                            disabled={p.isVerification}
                        >
                            Annuler
                        </button>
                        <button
                            type="submit"
                            className={styles.boutonPrincipal}
                            disabled={!complet || p.isVerification}
                        >
                            {p.isVerification
                                ? 'Vérification…'
                                : 'Choisir l’horaire'}
                        </button>
                    </>
                }
            >
                {client === null ? (
                    <RechercheClient onChoisir={choisirClient} />
                ) : (
                    <ClientChoisi
                        client={client}
                        onChanger={
                            clientVerrouille
                                ? undefined
                                : () => choisirClient(null)
                        }
                    />
                )}

                {p.erreurDonnees && (
                    <p className={styles.error}>{p.erreurDonnees}</p>
                )}
                {p.erreurForfaits && (
                    <p className={styles.error}>{p.erreurForfaits}</p>
                )}
                {client !== null && p.isChargementDonnees && !p.donnees && (
                    <p className={styles.info}>Chargement…</p>
                )}
                {p.donnees && (
                    <ChoixDemande
                        donnees={p.donnees}
                        forfaits={p.forfaits}
                        valeurs={valeurs}
                        onChange={modifierValeurs}
                        disabled={p.isVerification}
                    />
                )}

                {p.erreurVerification && (
                    <p className={styles.error} role="alert">
                        {p.erreurVerification}
                    </p>
                )}
            </EtapeTunnel>
        </form>
    );
}
