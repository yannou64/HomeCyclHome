import { useState } from 'react';
import { useInterventions } from '../../hooks/useInterventions';
import { InterventionCard } from '../InterventionCard/InterventionCard';
import { InterventionDetailDialog } from '../InterventionDetailDialog/InterventionDetailDialog';
import type { InterventionClient } from '../../types/clientIntervention.types';
import styles from './MesInterventions.module.scss';

/**
 * « Mes interventions » (US-01 « Consulter mes interventions 2.0 ») : deux
 * sections, À venir puis Passées, dans l'ordre renvoyé par l'API (RG2).
 * L'annulation se fait depuis le dialogue de détail (US-03).
 */
export function MesInterventions() {
    const { aVenir, passees, isLoading, error, reload } = useInterventions();
    const [detailId, setDetailId] = useState<string | null>(null);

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

    const sections: [string, InterventionClient[]][] = [
        ['À venir', aVenir],
        ['Passées', passees],
    ];

    return (
        <div className={styles.wrapper}>
            <h2 className={styles.pageTitle}>Mes interventions</h2>

            {sections.map(
                ([titre, liste]) =>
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
                                    />
                                ))}
                            </div>
                        </section>
                    ),
            )}

            {/* Annulation faite : la liste est rechargée */}
            <InterventionDetailDialog
                interventionId={detailId}
                onClose={() => setDetailId(null)}
                onAnnulee={reload}
            />
        </div>
    );
}
