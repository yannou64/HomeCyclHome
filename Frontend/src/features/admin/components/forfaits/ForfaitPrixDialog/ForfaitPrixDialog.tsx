import { useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '../../../../../shared/components/ui/dialog';
import type { Forfait } from '../../../types/forfaits.types';
import { jourAParis } from '../../../utils/jourCalendrier';
import styles from './ForfaitPrixDialog.module.scss';

interface ForfaitPrixDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (payload: {
        montant: number;
        dateDebut: string;
    }) => Promise<void>;
    item: Forfait | null;
}

// Date proposée par défaut : aujourd'hui, **à Paris** (fuseau d'exploitation).
// `toISOString()` donne le jour en UTC : entre minuit et 1h (2h en été), heure
// de Paris, il proposait encore la veille. On convertit donc l'instant présent
// en jour de Paris avec l'utilitaire partagé `jourAParis` ('AAAA-MM-JJ', le
// format attendu par <input type="date">).
const today = () => jourAParis(new Date().toISOString());

export function ForfaitPrixDialog({
    isOpen,
    onClose,
    onSubmit,
    item,
}: ForfaitPrixDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className={styles.content}>
                <DialogHeader>
                    <DialogTitle className={styles.title}>
                        Définir un prix — {item?.nom}
                    </DialogTitle>
                </DialogHeader>

                {item?.prixActif !== null && item?.prixActif !== undefined && (
                    <p className={styles.currentPrice}>
                        Prix actuel : <strong>{item.prixActif} €</strong>
                    </p>
                )}

                {/* Monté à chaque ouverture, démonté à la fermeture : l'état du
            formulaire repart toujours du forfait sélectionné. */}
                <ForfaitPrixForm
                    item={item}
                    onSubmit={onSubmit}
                    onClose={onClose}
                />
            </DialogContent>
        </Dialog>
    );
}

interface ForfaitPrixFormProps {
    item: Forfait | null;
    onSubmit: (payload: {
        montant: number;
        dateDebut: string;
    }) => Promise<void>;
    onClose: () => void;
}

// Contenu du dialogue. Rendu à l'intérieur de <DialogContent>, que Radix
// démonte à la fermeture : chaque ouverture crée un nouvel état, initialisé
// directement par useState, sans effet de recopie.
function ForfaitPrixForm({ item, onSubmit, onClose }: ForfaitPrixFormProps) {
    // Fonction d'initialisation : exécutée une seule fois, au montage.
    const [form, setForm] = useState(() => ({
        montant: item?.prixActif != null ? String(item.prixActif) : '',
        dateDebut: today(),
    }));
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        setError(null);
        try {
            await onSubmit({
                montant: Number(form.montant),
                dateDebut: form.dateDebut,
            });
            onClose();
        } catch {
            setError('Une erreur est survenue lors de la mise à jour du prix.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className={styles.form} noValidate>
            <div className={styles.field}>
                <label className={styles.label} htmlFor="montant">
                    Nouveau montant (€)
                </label>
                <input
                    id="montant"
                    type="number"
                    className={styles.input}
                    value={form.montant}
                    onChange={(e) =>
                        setForm((f) => ({ ...f, montant: e.target.value }))
                    }
                    min={0}
                    step={0.01}
                    required
                    autoFocus
                />
            </div>

            <div className={styles.field}>
                <label className={styles.label} htmlFor="dateDebut">
                    Date d'application
                </label>
                <input
                    id="dateDebut"
                    type="date"
                    className={styles.input}
                    value={form.dateDebut}
                    onChange={(e) =>
                        setForm((f) => ({ ...f, dateDebut: e.target.value }))
                    }
                    required
                />
            </div>

            {error && <p className={styles.error}>{error}</p>}

            <div className={styles.actions}>
                <button
                    type="button"
                    className={styles.cancelButton}
                    onClick={onClose}
                    disabled={isSubmitting}
                >
                    Annuler
                </button>
                <button
                    type="submit"
                    className={styles.submitButton}
                    disabled={isSubmitting}
                >
                    {isSubmitting ? 'En cours...' : 'Valider'}
                </button>
            </div>
        </form>
    );
}
