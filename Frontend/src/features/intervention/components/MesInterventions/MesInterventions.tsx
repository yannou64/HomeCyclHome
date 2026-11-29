import { useState } from 'react';
import { useInterventions } from '../../hooks/useInterventions';
import { InterventionCard } from '../InterventionCard/InterventionCard';
import { CancelInterventionDialog } from '../CancelInterventionDialog/CancelInterventionDialog';
import { InterventionDetailDialog } from '../InterventionDetailDialog/InterventionDetailDialog';
import type { InterventionClient } from '../../types/clientIntervention.types';
import styles from './MesInterventions.module.scss';

/**
 * « Mes interventions » (US-01 « Consulter mes interventions 2.0 ») : deux
 * sections, À venir puis Passées, dans l'ordre renvoyé par l'API (RG2).
 */
export function MesInterventions() {
    const { aVenir, passees, isLoading, error, cancelIntervention } =
        useInterventions();

    const [cancelingIntervention, setCancelingIntervention] =
        useState<InterventionClient | null>(null);
    const [detailId, setDetailId] = useState<string | null>(null);

    const handleConfirmCancel = async () => {
        if (!cancelingIntervention) return;
        await cancelIntervention(cancelingIntervention.id);
    };

    if (isLoading) {
        return (
            <p className={styles.message}>Chargement de vos interventions…</p>
        );
    }

    if (error) {
        return <p className={styles.error}>{error}</p>;
    }

    if (aVenir.length + passees.length === 0) {
        return (
            <p className={styles.message}>
                Vous n&apos;avez pas encore d&apos;intervention.
            </p>
        );
    }

    // L'annulation sera reprise par l'US-03 : bouton conservé tel quel sur
    // les interventions planifiées à venir
    const sections: [string, InterventionClient[], boolean][] = [
        ['À venir', aVenir, true],
        ['Passées', passees, false],
    ];

    return (
        <div className={styles.wrapper}>
            <h2 className={styles.pageTitle}>Mes interventions</h2>

            {sections.map(
                ([titre, liste, annulable]) =>
                    liste.length > 0 && (
                        <section key={titre} className={styles.section}>
                            <h3 className={styles.sectionTitle}>{titre}</h3>
                            <div className={styles.list}>
                                {liste.map((intervention) => (
                                    <InterventionCard
                                        key={intervention.id}
                                        intervention={intervention}
                                        onOpenDetail={() =>
                                            setDetailId(intervention.id)
                                        }
                                        onCancel={
                                            annulable &&
                                            intervention.statut === 'Planifiee'
                                                ? () =>
                                                      setCancelingIntervention(
                                                          intervention,
                                                      )
                                                : undefined
                                        }
                                    />
                                ))}
                            </div>
                        </section>
                    ),
            )}

            <InterventionDetailDialog
                interventionId={detailId}
                onClose={() => setDetailId(null)}
            />
            <CancelInterventionDialog
                intervention={cancelingIntervention}
                onClose={() => setCancelingIntervention(null)}
                onConfirm={handleConfirmCancel}
            />
        </div>
    );
}
