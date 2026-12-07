import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '../../../../../shared/components/ui/table';
import type { PaginationMeta } from '../../../../../shared/types/pagination.types';
import type {
    AdminInterventionListItem,
    OngletInterventions,
} from '../../../types/adminIntervention.types';
import { InterventionsPagination } from '../InterventionsPagination/InterventionsPagination';
import { COLONNES_ONGLETS } from './colonnesOnglets';
import styles from './AdminInterventionsList.module.scss';

interface AdminInterventionsListProps {
    onglet: OngletInterventions;
    interventions: AdminInterventionListItem[];
    isLoading: boolean;
    error: string | null;
    meta: PaginationMeta;
    onPageChange: (page: number) => void;
    onRowClick: (id: string) => void;
}

/**
 * Liste d'un onglet de la supervision : les colonnes de l'onglet (RG4), dans
 * l'ordre renvoyé par l'API (tri RG7), puis la pagination (RG8).
 */
export function AdminInterventionsList({
    onglet,
    interventions,
    isLoading,
    error,
    meta,
    onPageChange,
    onRowClick,
}: AdminInterventionsListProps) {
    const colonnes = COLONNES_ONGLETS[onglet];

    if (isLoading) return <p className={styles.message}>Chargement…</p>;
    if (error) return <p className={styles.error}>{error}</p>;
    if (interventions.length === 0) {
        return (
            <p className={styles.message}>Aucune intervention à afficher.</p>
        );
    }

    return (
        <div className={styles.wrapper}>
            <Table>
                <TableHeader>
                    <TableRow>
                        {colonnes.map((c) => (
                            <TableHead key={c.titre}>{c.titre}</TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {interventions.map((intervention) => (
                        // Ligne cliquable : ouvre le détail (dialogue V1
                        // jusqu'à la fiche de l'US-02), au clavier aussi
                        <TableRow
                            key={intervention.id}
                            className={styles.row}
                            onClick={() => onRowClick(intervention.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    onRowClick(intervention.id);
                                }
                            }}
                        >
                            {colonnes.map((c) => (
                                <TableCell key={c.titre}>
                                    {c.cellule(intervention)}
                                </TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>

            <InterventionsPagination meta={meta} onPageChange={onPageChange} />
        </div>
    );
}
