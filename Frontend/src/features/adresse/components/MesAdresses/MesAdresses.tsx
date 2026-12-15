import { useState, type ChangeEvent } from 'react';
import { useAdresses } from '../../hooks/useAdresses';
import { useAddressAutocomplete } from '../../hooks/useAddressAutocomplete';
import { CTAButton } from '../../../../shared/components/CTAButton/CTAButton';
import { Form } from '../../../../shared/components/Form/Form';
import type { Adresse } from '../../types/adresse.types';
import styles from './MesAdresses.module.scss';
import { getApiErrorMessage } from '../../../../shared/utils/apiError';

function formatAdresse(a: Adresse): string {
    const num = a.numero ? `${a.numero} ` : '';
    return `${num}${a.rue}, ${a.codePostal} ${a.ville}`;
}

function chipLabel(a: Adresse): string {
    return a.titreDescription ?? formatAdresse(a);
}

export function MesAdresses() {
    const {
        adresses,
        isLoading,
        error,
        createAdresse,
        updateAdresse,
        deleteAdresse,
    } = useAdresses();
    const { inputRef, decomposedAddress, clearAddress } =
        useAddressAutocomplete();

    // null = rien sélectionné, 'new' = création, string = id (PeutSeSituer.id) sélectionné
    const [selectedId, setSelectedId] = useState<string | 'new' | null>(null);
    const [titreDescription, setTitreDescription] = useState('');
    const [adressePrincipal, setAdressePrincipal] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    // Clic sur une adresse ou sur « Ajouter une adresse » : on sélectionne ET
    // on pré-remplit le formulaire dans le même gestionnaire d'événement (au
    // lieu d'un useEffect qui observait selectedId et provoquait un second
    // rendu).
    function selectAdresse(id: string | 'new') {
        setSelectedId(id);
        if (id === 'new') {
            setTitreDescription('');
            // Première adresse du client : principale par défaut.
            setAdressePrincipal(adresses.length === 0);
            clearAddress();
        } else {
            const adresse = adresses.find((a) => a.id === id);
            if (adresse) {
                setTitreDescription(adresse.titreDescription ?? '');
                setAdressePrincipal(adresse.adressePrincipal);
            }
        }
        setFormError(null);
    }

    // « Annuler » (règle « Abandonner une saisie ») : on referme le formulaire
    // sans rien enregistrer. selectedId revient à null, ce qui fait réapparaître
    // le bouton « Ajouter une adresse » en bas de la card.
    function fermerFormulaire() {
        setSelectedId(null);
        setFormError(null);
    }

    async function handleCreate() {
        if (!decomposedAddress) {
            setFormError(
                'Veuillez sélectionner une adresse dans la liste de suggestions.',
            );
            return;
        }

        setFormError(null);
        setIsSaving(true);

        try {
            await createAdresse({
                ...decomposedAddress,
                titreDescription: titreDescription || undefined,
                adressePrincipal,
            });
            // Pas de message : la nouvelle puce suffit (sobriété des textes).
            setSelectedId(null);
        } catch (err: unknown) {
            setFormError(
                getApiErrorMessage(
                    err,
                    'Une erreur est survenue. Veuillez réessayer.',
                ),
            );
        } finally {
            setIsSaving(false);
        }
    }

    async function handleUpdate() {
        if (!selectedId || selectedId === 'new') return;

        setFormError(null);
        setIsSaving(true);

        try {
            await updateAdresse(selectedId, {
                titreDescription: titreDescription || undefined,
                adressePrincipal,
            });
            setSelectedId(null);
        } catch {
            setFormError('Une erreur est survenue. Veuillez réessayer.');
        } finally {
            setIsSaving(false);
        }
    }

    async function handleDelete() {
        if (!selectedId || selectedId === 'new') return;
        setIsSaving(true);
        try {
            await deleteAdresse(selectedId);
            setSelectedId(null);
        } catch {
            setFormError('Impossible de désactiver cette adresse.');
        } finally {
            setIsSaving(false);
        }
    }

    const isNew = selectedId === 'new';
    const selectedAdresse = adresses.find((a) => a.id === selectedId);

    if (isLoading)
        return <p className={styles.loading}>Chargement de vos adresses…</p>;
    if (error) return <p className={styles.error}>{error}</p>;

    return (
        <div className={styles.wrapper}>
            <h2 className={styles.title}>Mes Adresses</h2>

            {/* Sélecteur d'adresses (l'ajout n'est plus une puce « + » : il a
                son propre bouton en bas de la card) */}
            <div className={styles.chipRow}>
                {adresses.map((adresse) => (
                    <button
                        key={adresse.id}
                        type="button"
                        className={[
                            styles.chip,
                            selectedId === adresse.id ? styles.chipActive : '',
                            adresse.adressePrincipal &&
                            selectedId !== adresse.id
                                ? styles.chipPrincipal
                                : '',
                        ].join(' ')}
                        onClick={() => selectAdresse(adresse.id)}
                    >
                        {chipLabel(adresse)}
                    </button>
                ))}
            </div>

            {/* Formulaire de création */}
            {isNew && (
                <Form
                    className={styles.form}
                    onSubmit={() => void handleCreate()}
                >
                    <div className={styles.field}>
                        <label htmlFor="autocomplete" className={styles.label}>
                            Adresse
                        </label>
                        <input
                            id="autocomplete"
                            ref={inputRef}
                            type="text"
                            className={styles.input}
                            placeholder="Ex : 12 rue de la Paix, Lyon"
                            autoComplete="off"
                        />
                    </div>

                    <div className={styles.field}>
                        <label
                            htmlFor="titreDescriptionNew"
                            className={styles.label}
                        >
                            Label (optionnel)
                        </label>
                        <input
                            id="titreDescriptionNew"
                            type="text"
                            className={styles.input}
                            value={titreDescription}
                            onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                setTitreDescription(e.target.value)
                            }
                            placeholder="Ex : Domicile, Bureau…"
                        />
                    </div>

                    {adresses.length > 0 && (
                        <div className={styles.toggleRow}>
                            <span className={styles.toggleLabel}>
                                Adresse principale
                            </span>
                            <label className={styles.toggleWrapper}>
                                <input
                                    type="checkbox"
                                    checked={adressePrincipal}
                                    onChange={(
                                        e: ChangeEvent<HTMLInputElement>,
                                    ) => setAdressePrincipal(e.target.checked)}
                                />
                                <span
                                    className={`${styles.toggleSlider} ${adressePrincipal ? styles.toggleSliderActive : ''}`}
                                />
                            </label>
                        </div>
                    )}

                    {formError && <p className={styles.error}>{formError}</p>}

                    <CTAButton
                        type="submit"
                        isLoading={isSaving}
                        disabled={!decomposedAddress}
                    >
                        Enregistrer
                    </CTAButton>

                    {/* Bouton secondaire, sous le bouton principal pleine largeur */}
                    <button
                        type="button"
                        className={styles.secondaire}
                        onClick={fermerFormulaire}
                        disabled={isSaving}
                    >
                        Annuler
                    </button>
                </Form>
            )}

            {/* Formulaire d'édition */}
            {selectedId && !isNew && selectedAdresse && (
                <Form
                    className={styles.form}
                    onSubmit={() => void handleUpdate()}
                >
                    {/* Adresse physique — lecture seule */}
                    <div className={styles.field}>
                        <span className={styles.label}>Adresse</span>
                        <p className={styles.addressReadonly}>
                            {formatAdresse(selectedAdresse)}
                        </p>
                    </div>

                    <div className={styles.field}>
                        <label
                            htmlFor="titreDescriptionEdit"
                            className={styles.label}
                        >
                            Label (optionnel)
                        </label>
                        <input
                            id="titreDescriptionEdit"
                            type="text"
                            className={styles.input}
                            value={titreDescription}
                            onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                setTitreDescription(e.target.value)
                            }
                            placeholder="Ex : Domicile, Bureau…"
                        />
                    </div>

                    {/* Toggle adresse principale */}
                    <div className={styles.toggleRow}>
                        <span className={styles.toggleLabel}>
                            Adresse principale
                        </span>
                        <label className={styles.toggleWrapper}>
                            <input
                                type="checkbox"
                                checked={adressePrincipal}
                                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                    setAdressePrincipal(e.target.checked)
                                }
                            />
                            <span
                                className={`${styles.toggleSlider} ${adressePrincipal ? styles.toggleSliderActive : ''}`}
                            />
                        </label>
                    </div>

                    {formError && <p className={styles.error}>{formError}</p>}

                    <CTAButton type="submit" isLoading={isSaving}>
                        Modifier
                    </CTAButton>

                    <button
                        type="button"
                        className={styles.secondaire}
                        onClick={fermerFormulaire}
                        disabled={isSaving}
                    >
                        Annuler
                    </button>

                    {adresses.length > 1 && (
                        <button
                            type="button"
                            className={styles.deleteBtn}
                            onClick={() => void handleDelete()}
                            disabled={isSaving}
                        >
                            Désactiver
                        </button>
                    )}
                </Form>
            )}

            {/* Bouton d'ajout, toujours à la même place : en bas de la card.
                Il n'est affiché que quand aucun formulaire n'est ouvert, pour
                qu'une seule action soit proposée à la fois. */}
            {selectedId === null && (
                <button
                    type="button"
                    className={styles.secondaire}
                    onClick={() => selectAdresse('new')}
                >
                    Ajouter une adresse
                </button>
            )}
        </div>
    );
}
