# CLAUDE.md — Frontend HomeCycl'Home

Complète le `CLAUDE.md` racine avec les conventions du frontend. Les règles
d'affichage métier (libellés, statuts visibles, ce que chaque rôle voit) sont dans la
spec du vault, pas ici.

**Ces conventions décrivent le code tel qu'il est.** Un nouveau code les suit ; un
code existant qui s'en écarte est corrigé quand on le touche.

---

## 1. Stack

| Outil | Usage |
|---|---|
| React 19 + Vite | Framework + bundler |
| TypeScript (`strict`) | Typage statique |
| React Router 7 | Routing SPA, pages chargées en `React.lazy()` |
| Axios | Client HTTP unique (`shared/services/apiClient`) |
| SCSS Modules | Styles de tous les composants, admin compris (section 4) |
| shadcn/ui (Radix) | Composants d'interface de l'admin (`shared/components/ui/`) |
| Tailwind v4 | Uniquement à l'intérieur des composants shadcn |
| FullCalendar | Calendriers (réservation, planning) |
| Google Maps JS API | Autocomplete d'adresse (section 7) |
| Prettier | Formatage, configuration `.prettierrc` à la racine du dépôt |

**Tests :** aucun test frontend (décision ouverte, consignée dans le Journal de
développement du vault). Un changement de comportement se vérifie à la main.

---

## 2. Structure

```
src/
├── app/
│   ├── providers/<nom>Context/   # un contexte global = 4 éléments :
│   │                             #   <nom>.context.ts (createContext),
│   │                             #   <Nom>Context.tsx (Provider),
│   │                             #   use<Nom>.ts (hook d'accès), types/
│   ├── router/                   # ProtectedRoute
│   ├── styles/                   # SCSS global, tokens du design system, tailwind.css
│   ├── App.tsx                   # routes, pages en lazy()
│   └── main.tsx
├── assets/
├── features/<nom>/               # une fonctionnalité métier
│   ├── components/<Composant>/   # <Composant>.tsx + <Composant>.module.scss
│   ├── hooks/                    # use<Quelque chose>.ts
│   ├── services/                 # <nom>Service.ts
│   ├── types/                    # <nom>.types.ts
│   └── utils/                    # fonctions pures (optionnel)
├── pages/                        # une page = une route, orchestre des features
└── shared/
    ├── components/               # composants génériques ; ui/ = shadcn (généré)
    ├── hooks/                    # useAsyncData, usePagination, useIsMobile…
    ├── services/                 # apiClient (instance Axios + intercepteurs)
    ├── types/                    # types transverses
    └── utils/                    # apiError, cn, timeUtils…
```

- Spécifique à une fonctionnalité → `features/<nom>/` ; réutilisé par plusieurs →
  `shared/`.
- Pas de `app/config/` : les variables d'environnement se lisent par
  `import.meta.env.VITE_*`. Pas de React Query : les appels passent par le schéma de
  la section 5.

---

## 3. Conventions de code

**Nommage :**

| Élément | Convention | Exemple |
|---|---|---|
| Composant | `PascalCase`, un dossier par composant | `ForfaitFormDialog/ForfaitFormDialog.tsx` |
| Props | `interface <Composant>Props` | `interface ForfaitFormDialogProps` |
| Hook | `use` + `camelCase` | `useAdminForfaits.ts` |
| Service | objet `<nom>Service` | `adminForfaitsService.ts` |
| Fichier de types | `<nom>.types.ts` | `forfaits.types.ts` |
| Type d'une réponse API | nom de la ressource, sans suffixe | `Forfait`, `AdminUser`, `PaginatedUsers` |
| Corps de requête | suffixe `Payload` | `CreateZonePayload` |
| Paramètres d'URL | suffixe `Params` | `GetUsersParams` |
| Classe CSS (module) | `camelCase` | `.headerWrapper` |

- Données : `type` ; props de composant : `interface`. Pas de préfixe `I`.

**Exports :** composants en `export function` nommé. Les **pages** sont les seules en
`export default`, parce que `React.lazy()` l'exige.

**TypeScript :** `strict`, jamais `any`. Pas de transtypage forcé (`as { … }`) pour
lire une erreur : `getApiErrorMessage` ou `axios.isAxiosError` (section 5).

**Composants :** fonctionnels, une responsabilité. Viser moins de 150 lignes ;
plusieurs composants existants dépassent : on les découpe quand on les modifie, pas
dans un lot à part.

**Formatage :** `npm run format` (Prettier, configuration racine : 4 espaces,
guillemets simples, virgules finales). `npm run format:check` doit passer avant un
commit. Les composants `shared/components/ui/` ne sont pas formatés (code généré).

---

## 4. Styles et design system

Valeurs du design system : `CLAUDE.md` racine et `src/app/styles/_variables.scss`.
**Toujours consulter `_variables.scss` avant d'écrire un style ; jamais de valeur en
dur.**

**SCSS Modules partout**, admin compris :
- un `<Composant>.module.scss` colocalisé par composant ;
- variables importées par chemin relatif vers `app/styles/index`, par exemple depuis
  `src/features/auth/components/LoginForm/` :
  `@use '../../../../app/styles/index' as *;` ;
- jamais de style global dans un module (uniquement dans `global.scss`) ;
- `composes` seulement à l'intérieur d'un même fichier : entre deux modules
  SCSS, Vite lit le fichier cible comme du CSS brut, sans le compiler, et le
  build échoue. Entre deux modules, partager la règle par un mixin de
  `app/styles/_mixins.scss` (`@include`) ; un style déjà recopié (exemple :
  `admin/components/planning/EcranPlanification`) passe au mixin quand on le
  touche.

**Admin — shadcn/ui :** les écrans d'administration utilisent les composants de
`shared/components/ui/` (`Dialog`, `Table`, `Tabs`, `Pagination`, `Button`). Ils
sont stylés par une classe de module passée en `className`. Tailwind ne sert qu'à
l'intérieur de ces composants : **pas de classes Tailwind dans nos propres
composants.** Deux feuilles :
- `app/styles/shadcn.css` : utilitaires Tailwind et variables shadcn, **sans
  preflight**. À importer par tout composant hors admin qui utilise un composant
  shadcn (exemple : `user/components/DeleteAccountSection`) ;
- `app/styles/tailwind.css` : `shadcn.css` + preflight, importée **uniquement** par
  `AdminLayout`. Le preflight remettrait à zéro les styles SCSS du site client.

Ajout d'un composant : CLI shadcn (`components.json`), helper `cn` dans
`shared/utils/cn`.

**Couleurs d'état :** `$color-error` pour les messages d'erreur (classe `.error`),
`$color-danger` pour les actions destructrices et les signaux de conflit,
`$color-warning` pour les avertissements. Jamais la valeur hexadécimale dans un
composant.
- **Message de succès** et état actif (badge « Actif ») : fond `$color-success`
  (le vert menthe de la charte, choix de Yannick du 16/12/2026), texte
  `$color-text-primary`. Jamais en couleur de texte : il est trop pâle.
  Références : `admin/components/planning/PlanificationForm` (`.confirmation`),
  `user/components/ProfileForm` (`.success`).
- **Statut d'une intervention** (choix de Yannick du 07/12/2026), pour les badges
  et les compteurs d'onglet : *En conflit* `$color-danger` sur
  `rgba($color-danger, 0.1)` ; *Réalisée* (à clôturer) `$color-warning` sur
  `$color-warning-bg` ; *Réalisée · clôturée* `$color-text-primary` sur
  `$color-myGreen` ; *Planifiée* neutre, `$color-text-primary` sur
  `$color-myLightGreen` avec bordure `$color-border` ; *Annulée* gris,
  `$color-text-label` sur `rgba($color-text-label, 0.12)`. Libellés :
  `admin/utils/interventionStatut.ts` (`statutAffiche`, `libelleStatut`).
  Recopiées dans les modules qui les affichent (`composes` impossible entre
  fichiers) : `AdminInterventionsList`, `AdminInterventionsSection`,
  `FicheEntete`.
- **Histogramme** (palette C, validée par le skill dataviz, choix de Yannick
  du 16/12/2026) : *Planifiée* `$color-graphe-planifiee`, *En conflit*
  `$color-danger`, *Réalisée* `$color-graphe-realisee`. Le texte (légende,
  valeurs) reste à la couleur du texte, jamais à celle de la série. Référence :
  `admin/components/dashboard/HistogrammeMois` (SVG écrit à la main).

**Tailles et hauteurs** (option B « Lisible », choix de Yannick du 16/12/2026) :
- `$font-size-label` (14 px) : libellé de formulaire, message d'erreur, texte
  ou lien secondaire. `$font-size-caption` (12 px) : pastille, compteur, texte
  d'appoint d'une case serrée (cartes et frise du planning).
- Champ de saisie (`input`, `select`, `textarea`) : mixin `champ`
  (`$hauteur-controle`, 48 px ; texte de 16 px, en dessous Safari sur iPhone
  zoome au focus).
- Bouton secondaire : mixin `bouton-secondaire`, le seul du site, admin compris,
  à la hauteur d'un champ. Bouton principal : `shared/components/CTAButton`
  (`$hauteur-cta`, 56 px, 18 px en gras) ; dans un formulaire de l'admin,
  mixin `bouton-principal-admin`.
- Gras (`$font-semibold`, `$font-bold`) réservé aux titres, au bouton principal
  et aux pastilles ; graisse normale ailleurs. Corrigé quand on touche un
  fichier.
- Titres : interlignage `$line-height-titre` (1,2), déjà porté par les `h1` à
  `h3` de `_base.scss` et par les mixins de titre.
- Card d'une page du site client : `shared/components/Card` telle quelle
  (largeur `$largeur-etape`, padding `$spacing-md`, ombre `$shadow-sm`), sans
  surcharge.

**Tableau de bord de l'admin :** une card commune,
`admin/components/dashboard/CarteTableauDeBord` (titre, chiffre, sous-texte ;
un `<button>` si elle est cliquable), et les mixins `cadre-tableau-de-bord` et
`libelle-tableau-de-bord`, partagés avec le bloc de l'activité du mois.

**Constantes d'affichage partagées :** une correspondance utilisée à plusieurs
endroits (couleur de zone → code hexadécimal…) vit dans un seul fichier de `shared/`.
Ses valeurs viennent de la spec.
- **Couleur d'une zone** : `shared/utils/couleursZones.ts`. Toujours afficher
  `couleurAffichee(zone)` (gris si la zone est inactive), jamais la couleur
  enregistrée directement ; l'API ne transmet que le nom de la couleur.
- **Limites des photos** (nombre, formats, taille) : `shared/utils/limitesPhotos.ts`,
  `refusPhotos(fichiers, reste)` pour le message avant l'envoi. Les mêmes valeurs
  que la route photos du backend, qui les revérifie.

**Espace technicien :** mobile d'abord, sans le carrousel ni le pied de page du
site. Briques en place, à réutiliser par les écrans suivants :
- cadre commun `technicien/components/EspaceTechnicien` (en-tête propre
  `TechnicienHeader`, menu *Mes interventions* et *Déconnexion*) ;
- « tirer pour actualiser » : `technicien/hooks/useTirerPourActualiser`
  (écouteurs tactiles, sans dépendance) ;
- liens Appeler, Mail, Itinéraire : `technicien/utils/liensContact` ;
- saisie d'un montant au clavier du téléphone (virgule, deux décimales au
  plus, champ texte en `inputMode="decimal"`) : `technicien/utils/montantSaisi` ;
- retour à la liste avec un message : `navigate('/technicien', { state: {
  message } })` pour un refus, `{ message, succes: true }` pour un succès ;
  la liste l'affiche en erreur ou en confirmation.
- titre d'un écran de liste en bandeau blanc pleine largeur (marges négatives
  sur le padding du cadre) : `technicien/components/MesInterventionsTechnicien` ;
- informations regroupées en cartes blanches, une par thème :
  `technicien/components/FicheInterventionTechnicien` (classe `.carte`).

**Styles inline :** seulement pour une valeur calculée à l'exécution (variable CSS,
durée d'animation).

**Illustration animée** (accueil, choix de Yannick du 16/12/2026) : un SVG
autonome, ses animations CSS dans son propre `<style>`, arrêtées par
`prefers-reduced-motion` ; affiché par une `<img alt="">` (décoratif). Fond
transparent, jamais d'aplat de la couleur du fond (un masque SVG pour
découper). Référence : `assets/images/IllustrationAccueil.svg`, passée à
`PageLayout` (prop `illustration`) : desktop seulement, cachée quand
l'avertissement s'affiche, elle rétrécit quand la hauteur manque et disparaît
sur un écran trop bas (`$bp-hauteur-illustration`). Pour lui laisser de la
place, le carrousel de l'accueil prend un quart de la hauteur, borné entre 160
et 240 px, dès la tablette (768 px de large ; choix de Yannick du 16/12/2026).

**Composants UI clés de la maquette :** `Header` (états `unauthenticated` |
`authenticated`), `MobileMenu` (drawer orange), `AddressBlock` (Autocomplete + CTA),
`Footer` (fond mocha, liens légaux, copyright).

**Logo** (l'« étiquette », choix de Yannick du 16/12/2026), dans le style de
l'illustration de l'accueil : `shared/components/HeroBrand` (grand logo, SVG
écrit dans la page pour que son texte prenne la police Nunito du site) et
`shared/components/LogoMaison` (la maison seule, `blanc` sur le fond orange
des en-têtes, en traits plus fins ; ses tracés, `MaisonVelo`, sont partagés
avec le grand logo). Dessin dans le TSX, couleurs dans le SCSS. Le grand logo
est centré sur la photo (`PageLayout`) : sur mobile, à la largeur de la card,
avec au moins `$spacing-sm` de marge (la photo grandit sur tablette) ;
l'avertissement de l'accueil le remplace quand il s'affiche.

### Règles d'interface (uniformisation)

Une même action a **le même libellé, la même forme et la même place** partout dans
l'application. Avant de créer ou de modifier un composant : appliquer ces règles ;
un composant existant qui s'en écarte est corrigé quand on le touche. Une règle
manque ou ne convient pas : la proposer à Yannick, puis l'ajouter ici.

**Revenir, annuler, étape précédente** — trois actions distinctes :

| Action | Libellé | Forme et place |
|---|---|---|
| Quitter l'écran pour l'écran parent | « ← Retour » | Lien texte (couleur `$color-text-label`, souligné au survol), **en haut à gauche, au-dessus du titre**. Jamais de doublon en bas de l'écran |
| Abandonner une saisie (formulaire, dialogue) | « Annuler » | Bouton secondaire, **en bas, juste à gauche** du bouton principal ; **dessous** sur un écran mobile (voir « Boutons d'un écran mobile ») |
| Étape précédente d'un tunnel | « Retour » | Réservation (mobile d'abord) : lien texte souligné (`$color-text-label`), **sous** le bouton principal de l'étape. Création par l'admin (desktop) : « ← Retour » **en haut à gauche** (à la première étape, il quitte l'écran ; choix de Yannick du 15/12/2026) |

- Exception : quand l'action principale est elle-même une annulation
  (« Confirmer l'annulation »), le bouton de renoncement s'appelle « Retour »,
  pour ne pas afficher deux « Annuler ».
- Références : `admin/components/planning/ModeleForm` (retour et
  annuler), `shared/components/EtapeTunnel` (étape précédente : prop
  `onRetour`).

**Confirmer depuis un dialogue** — une action lancée depuis un dialogue (annuler,
confirmer) se confirme **dans ce même dialogue**, jamais dans un second dialogue
empilé. La confirmation **remplace** le contenu du dialogue ; « Retour » rend le
contenu d'avant. Référence : `intervention/components/AnnulationIntervention`,
composant contrôlé : l'état `enConfirmation` vit dans le parent
(`InterventionDetailDialog`), qui n'affiche plus que la confirmation.

*Règles suivantes : recette du 11/12/2026, tri validé le 15/12/2026. Leur
composant de référence est désigné quand le lot qui les applique est livré.*

**Boutons d'un écran mobile** (une page, pas un dialogue) — le bouton principal
prend **toute la largeur** ; les boutons secondaires sont **dessous**, pleine
largeur aussi. Le groupe est **ancré en bas de l'écran**, séparé du contenu par
un espace. Mixins `actions-ecran` et `bouton-secondaire`
(`app/styles/_mixins.scss`). L'ancrage suppose que chaque niveau, du cadre à
l'écran, est une colonne flex en `flex: 1` (cadre en `min-height: 100dvh`).
Référence : `technicien/components/FormulairePaiement` dans
`technicien/components/EspaceTechnicien`.

**Dialogue** — la croix de fermeture ne recouvre **jamais le titre** : l'en-tête
lui réserve sa place, sur la ligne du titre (correction unique dans
`shared/components/ui/dialog.tsx`). Les boutons sont **côte à côte, de même
largeur**, séparés du message par un espace ; « Annuler » ou « Retour » à gauche
du bouton principal. Le titre va toujours dans `DialogHeader` (c'est lui qui
réserve la place de la croix). Mixins `actions-dialogue` et `bouton-secondaire`.
Référence : `technicien/components/ConfirmationDeclaration`.

**Étapes d'un tunnel** (réservation du client, création d'une intervention par
l'admin) — un **seul gabarit** : même titre d'étape (taille et position), même
padding de card, card qui occupe la hauteur disponible, boutons **en bas de la
card**, **une seule étape visible** à la fois. Composant partagé
`shared/components/EtapeTunnel` (`titre`, contenu, `actions`, `onRetour`) :
card blanche (choix de Yannick du 15/12/2026), titre au mixin `titre-etape`,
largeur `$largeur-etape`. Un formulaire l'enveloppe dans un `<Form>` en
`display: contents`, pour que la card reste étirée par la colonne. Variante
`admin` (desktop) : card pleine largeur, boutons en ligne à droite (« Annuler »
à gauche du principal), étape précédente en « ← Retour » en haut. Une étape
qu'on peut revisiter sans perdre sa saisie reste montée mais cachée
(`hidden`). Références : `reservation/components/CycleEtForfaitForm` (client),
`admin/components/interventions/CreationIntervention` (admin).

**Sobriété des textes** — aucun texte d'explication ni de récapitulatif quand
l'interface montre déjà l'information (sélection, pastille, état). L'information
passe par l'interface. Un texte exigé par un critère reste (par exemple
l'avertissement « irréversible »). Exemples : `reservation/components/AuthStep`
(titre et boutons, sans texte), `reservation/components/AvertissementLimite`.

**Formulaire court en card** (accueil, connexion) — sur mobile, la card prend la
largeur de l'écran moins sa marge ; un espace fixe sépare le dernier champ du
bouton ; le libellé du champ principal devient le **titre de la card**
(mixin `titre-etape`, un `<label>` dans le `<h2>`, en `font: inherit` contre
la règle globale des libellés), exception à la règle des
libellés de formulaire (choix de Yannick du 15/12/2026). Sur desktop, la card
de connexion est centrée verticalement (`PageLayout`, option `centrer`).
Références : `adresse/components/AdresseSelector`,
`auth/components/LoginForm` dans `pages/LoginPage`.

---

## 5. Données, appels API et état

**Schéma obligatoire :** `Composant → Hook → Service → API`. Un composant n'importe
jamais un service ni `apiClient`.

**Service :** un objet nommé, `async/await`, retourne `r.data`. Référence :
`features/admin/services/adminUsersService.ts`.

```typescript
export const featureService = {
    async getAll(): Promise<Feature[]> {
        const r = await apiClient.get<Feature[]>('/endpoint');
        return r.data;
    },
};
```

**Charger une donnée : `shared/hooks/useAsyncData`.** Aucun hook ne gère son
chargement à la main.

```typescript
const loadForfaits = () => adminForfaitsService.getAll(); // hors du composant

export function useAdminForfaits() {
    const { data: items, isLoading, error, reload } = useAsyncData<Forfait[]>(
        loadForfaits, [], 'Impossible de charger les forfaits.',
    );
    const createItem = async (payload: ForfaitPayload) => {
        await adminForfaitsService.create(payload);
        reload(); // recharge après une modification
    };
    return { items, isLoading, error, createItem };
}
```

- Le **loader doit être stable** : défini hors du composant, ou en `useCallback` avec
  ses dépendances (filtres, page, identifiant). Quand elles changent, la donnée est
  rechargée et `isLoading` repasse à `true` tout seul.
- `{ enabled: false }` suspend le chargement (dialogue fermé, utilisateur non
  connecté).
- Référence avec filtres : `features/admin/hooks/useAdminUsers.ts`.

**Ouvrir une section de l'admin avec des filtres** (un clic du tableau de
bord) : `AdminLayout` garde l'état d'arrivée et le passe à la section en
`ongletInitial` ou `filtresInitiaux`. Le hook ne le lit qu'au premier rendu
(`useState(filtresInitiaux)`) ; le menu latéral le remet à zéro. Les champs de
filtre sont contrôlés par l'état du hook, pour afficher un filtre posé
ailleurs. Références : `admin/components/interventions/AdminInterventionsSection`,
`admin/components/users/AdminUsersSection`.

**Déclencher une action** (connexion, envoi de formulaire, suppression) : état local
`isLoading` / `error` modifié **dans la fonction appelée par l'événement**. Référence :
`features/user/hooks/useUpdateProfile.ts`.

**Erreurs de l'API :** `getApiErrorMessage(err, 'Message par défaut')`
(`shared/utils/apiError`) dans le `catch`. Il gère le message unique d'une exception
métier et la liste de messages du `ValidationPipe`. Quand le backend joint un code
métier au refus (`{ message, code }`), `getApiErrorCode(err)` le lit pour que
l'écran réagisse (retour au calendrier…) sans comparer de message.
Un refus codé qui arrive au **chargement** d'une donnée (et non sur une action)
est transformé en résultat par le loader, parce que `useAsyncData` ne garde
d'une erreur qu'un texte fixe. Référence : `technicien/hooks/useFicheInterventionTechnicien`.

**Effets et état (règle `react-hooks/set-state-in-effect`, imposée par le lint) :**
- jamais de `setState` synchrone dans un `useEffect` ; un effet sert à se
  synchroniser avec l'extérieur (API, DOM, abonnement) ;
- un état qui découle d'une action de l'utilisateur se modifie dans le gestionnaire
  d'événement (référence : `selectCycle` dans `cycle/components/MesCycles`) ;
- ce qui se calcule à partir d'autres données ne se stocke pas : on le calcule au
  rendu ;
- **formulaire dans un dialogue :** l'état vit dans un sous-composant rendu dans
  `<DialogContent>`, que Radix démonte à la fermeture ; il s'initialise par
  `useState(() => …)` à chaque ouverture. Référence :
  `admin/components/forfaits/ForfaitFormDialog`.

---

## 6. Authentification

- `access_token` et `refresh_token` en cookies `HttpOnly`, inaccessibles au
  JavaScript. Renouvellement silencieux par l'intercepteur de `apiClient`.
- Session et rôle via `useAuth()` (`app/providers/authContext`).
- Routes protégées : `ProtectedRoute` (`app/router/ProtectedRoute.tsx`) avec `roles`.

---

## 7. Google Maps

- Uniquement `@googlemaps/js-api-loader` (pas `@react-google-maps/api`).
- Configuration unique dans `shared/utils/googleMaps.ts` (`setOptions` appelé une
  seule fois) : importer `importLibrary` depuis ce module, jamais directement
  depuis `@googlemaps/js-api-loader`.
- Autocomplete limité à la France (`componentRestrictions: { country: 'fr' }`).
- Une adresse sélectionnée est décomposée (`numero`, `rue`, `codePostal`, `ville`,
  `latitude`, `longitude`, `googlePlaceId`) avant envoi : jamais d'adresse brute.
  Implémentation : `features/adresse/hooks/useAddressAutocomplete.ts`.

---

## 8. Maquettes — vault puis Figma

**Écrans V2 :** wireframes et maquettes de travail dans le vault
(`2. Conception/4. Wireframes/` : `planning 2.0`, `intervention 2.0` ;
`2. Conception/5. Maquettes/` : `Maquette-planning 2.0`). Les lire avant
d'implémenter un écran V2 : ils fixent la structure et le parcours.

**Espace technicien :** mobile d'abord (usage terrain), desktop ensuite.

**MCP Figma** (valeurs visuelles des composants existants) : consulter la maquette,
extraire les valeurs exactes, implémenter en SCSS Modules, signaler toute
incohérence entre maquette, wireframe du vault et design system.

---

## 9. Points d'attention

- **Responsive first** : mobile, puis desktop.
- **Accessibilité** : attributs ARIA, HTML sémantique, focus visible.
- **Variables d'environnement** préfixées `VITE_` ; jamais de clé API en dur.
- **Heure affichée** : formatée par `Intl.DateTimeFormat` avec
  `timeZone: 'Europe/Paris'` (le fuseau d'exploitation), jamais par `getHours()`.
  Références : `technicien/utils/formatInterventionTechnicien`,
  `intervention/utils/formatIntervention` (client).
  Exception assumée : le calendrier du tunnel de réservation
  (`shared/utils/horaires`, `shared/components/CalendrierHoraires`, partagé avec la création par l'admin) suit le fuseau du navigateur, comme la grille
  FullCalendar qu'il accompagne ; corriger l'heure seule désaccorderait la
  grille et le récapitulatif. Passage à Europe/Paris en attente (note *Écarts*
  du vault, 10/12/2026).

---

## 10. Avant de commiter

Depuis `Frontend/` :
```bash
npm run lint          # aussi lancé par le hook pre-commit et la CI
npm run format:check
npm run build         # type-check + build Vite
```
