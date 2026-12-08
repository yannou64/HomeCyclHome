import {
    Pagination,
    PaginationContent,
    PaginationItem,
    PaginationLink,
    PaginationNext,
    PaginationPrevious,
} from '../../../../../shared/components/ui/pagination';
import type { PaginationMeta } from '../../../../../shared/types/pagination.types';
import styles from './InterventionsPagination.module.scss';

interface InterventionsPaginationProps {
    meta: PaginationMeta;
    onPageChange: (page: number) => void;
}

/**
 * Pagination des onglets (20 par page, RG8), sortie d'AdminInterventionsList
 * pour garder la liste courte. Masquée quand il n'y a qu'une page.
 */
export function InterventionsPagination({
    meta,
    onPageChange,
}: InterventionsPaginationProps) {
    if (meta.totalPages <= 1) return null;

    const premiere = meta.page === 1;
    const derniere = meta.page === meta.totalPages;

    // href="#" + preventDefault : le composant shadcn rend des liens, mais
    // changer de page ne change pas d'URL
    return (
        <Pagination>
            <PaginationContent>
                <PaginationItem>
                    <PaginationPrevious
                        href="#"
                        onClick={(e) => {
                            e.preventDefault();
                            if (!premiere) onPageChange(meta.page - 1);
                        }}
                        aria-disabled={premiere}
                        className={premiere ? styles.inactif : undefined}
                    />
                </PaginationItem>
                {Array.from({ length: meta.totalPages }, (_, i) => i + 1).map(
                    (p) => (
                        <PaginationItem key={p}>
                            <PaginationLink
                                href="#"
                                isActive={meta.page === p}
                                onClick={(e) => {
                                    e.preventDefault();
                                    onPageChange(p);
                                }}
                            >
                                {p}
                            </PaginationLink>
                        </PaginationItem>
                    ),
                )}
                <PaginationItem>
                    <PaginationNext
                        href="#"
                        onClick={(e) => {
                            e.preventDefault();
                            if (!derniere) onPageChange(meta.page + 1);
                        }}
                        aria-disabled={derniere}
                        className={derniere ? styles.inactif : undefined}
                    />
                </PaginationItem>
            </PaginationContent>
        </Pagination>
    );
}
