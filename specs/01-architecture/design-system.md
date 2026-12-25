# Design System — Charte Graphique, UI & UX

## 1. Identité Visuelle & Palette (Tokens CSS shadcn/ui — HSL)

Direction artistique : **Clean Modern SaaS** — neutres Slate froids pour le confort de lecture prolongé en environnement ERP, accent Indigo profond inspirant rigueur et confiance, et statuts sémantiques immédiatement distinguables.

### Mode Clair (`:root`)

```css
:root {
  --background: 210 40% 98%;
  --foreground: 222 47% 11%;
  --card: 0 0% 100%;
  --card-foreground: 222 47% 11%;
  --primary: 226 71% 45%;
  --primary-foreground: 210 40% 98%;
  --secondary: 214 32% 91%;
  --secondary-foreground: 222 47% 11%;
  --muted: 210 40% 96%;
  --muted-foreground: 215 16% 47%;
  --border: 214 32% 91%;
  --radius: 0.5rem;
}
```

### Mode Sombre (`.dark`)

```css
.dark {
  --background: 222 47% 7%;
  --foreground: 210 40% 98%;
  --card: 222 47% 11%;
  --card-foreground: 210 40% 98%;
  --primary: 224 76% 60%;
  --primary-foreground: 222 47% 11%;
  --secondary: 217 33% 17%;
  --secondary-foreground: 210 40% 98%;
  --muted: 217 33% 17%;
  --muted-foreground: 215 20% 65%;
  --border: 217 33% 19%;
}
```

### Couleurs Sémantiques Métier

| Statut métier | Palette | Mode Clair | Mode Sombre | Exemples d'usage |
| :--- | :--- | :---: | :---: | :--- |
| **Succès** | Emerald | `emerald-600` | `emerald-400` | Facture payée, document validé, règlement lettré |
| **Attention** | Amber | `amber-600` | `amber-400` | Paiement partiel, devis en attente, stock faible |
| **Erreur / Alerte** | Rose | `rose-600` | `rose-400` | Facture impayée/échue, document annulé, erreur critique |
| **Information** | Sky | `sky-600` | `sky-400` | Document brouillon, statut informatif |

### Personnalisation Multi-Tenant (`apps/storefront` — V4)
- Chaque boutique e-commerce injecte dynamiquement côté serveur les variables CSS `--primary` et `--primary-foreground` issues de la configuration du tenant.
- Les surfaces neutres (`--background`, `--card`, `--border`), l'échelle typographique et les exigences de contraste WCAG AA restent verrouillés par le Design System.

---

## 2. Typographie & Échelle

- **Police Latine (`lang="fr"` / `en`) :** `Inter` (ou `Geist`).
- **Police Arabe (`lang="ar"`) :** `IBM Plex Sans Arabic`, chargée proprement avec `font-display: swap`.
- **Alignement numérique :** Classe `tabular-nums` obligatoire sur tous les montants financiers, quantités, taux fiscaux et colonnes numériques de tableaux.

| Niveau | Classes Tailwind | Usage |
| :--- | :--- | :--- |
| **Titre de page** | `text-2xl font-semibold tracking-tight` | En-tête principal d'écran |
| **Titre de section** | `text-lg font-medium` | Cartes, blocs de formulaire, tiroirs |
| **Corps** | `text-sm` | Texte standard, cellules de tableau, champs |
| **Métadonnées** | `text-xs text-muted-foreground` | Sous-titres, horodatages, aides de champ |

---

## 3. Catalogue de Composants (`packages/ui`)

- **Tableaux de données ERP :** `@tanstack/react-table` + `Table` shadcn — tri multi-colonnes, filtres combinés, pagination côté serveur, états vides illustrés et skeletons de chargement.
- **Formulaires :** `react-hook-form` + `zod` + `Form` shadcn — validation inline claire et messages d'erreur traduits via le namespace `errors`. Les composants partagés `<Label required />` et `<FormLabel required />` centralisent le rendu de l'astérisque obligatoire (`<span className="text-destructive ms-1" aria-hidden="true">*</span>`), en coordination avec `aria-required="true"` sur le champ de saisie associé (zéro `*` dans les fichiers de locales).
- **Feedback & Statuts :**
  - `Sonner` : toasts non bloquants (création, sauvegarde, erreurs réseau).
  - `AlertDialog` : confirmations obligatoires sur actions irréversibles (ex. validation légale définitive d'une facture immuable, émission d'un avoir).
  - `Badge` : statuts normalisés utilisant les couleurs sémantiques métier.
- **Navigation & Détails :**
  - `Sheet` : tiroir latéral responsive (ouverture logique `end` / `start` selon LTR/RTL).
  - `Command` : palette de recherche et navigation rapide (`Ctrl+K` / `Cmd+K`) dans l'ERP.

---

## 4. Bonnes Pratiques UI/UX — Back-Office ERP (`apps/erp-web`)

- **Haute densité maîtrisée :** Grille d'espacement stricte `4px`/`8px` maximisant la densité d'information utile sans surcharge visuelle.
- **Layout App Shell :**
  - **Sidebar rétractable :** Navigation hiérarchique avec groupes accordéons dépliables filtrés dynamiquement via `<Can permission="..." / anyOf={[...]}>` (issu de `usePermissions()`).
  - **Topbar fixe :** Fil d'Ariane (breadcrumb), sélecteur d'exercice fiscal actif, sélecteur de langue (`FR`/`AR`), bascule de thème (`Light`/`Dark`/`System`) et menu profil utilisateur.

### 4.1 Arborescence de Navigation de la Sidebar (`apps/erp-web`)

La sidebar du Back-Office ERP structure les écrans d'administration et de paramétrage en menus parents accordéons dépliables :

| Niveau / Groupe | Libellé FR | Libellé AR | Sous-éléments & Routes canoniques | Condition d'affichage RBAC |
| :--- | :--- | :--- | :--- | :--- |
| **Racine** | Accueil | الرئيسية | Tableau de bord (`/`) | Utilisateur authentifié |
| **Menu parent (accordéon)** | **Ventes** | **المبيعات** | • **Fiche Client 360°** (`/clients`, `/clients/:id`)<br>• **Devis** (`/sales/quotes`)<br>• **Commandes** (`/sales/orders`)<br>• **Bons de Livraison** (`/sales/delivery-notes`)<br>• **Factures** (`/sales/invoices`)<br>• **Avoirs** (`/sales/credit-notes`) | Permission groupe `menu:sales` + au moins un sous-élément autorisé (pour `Fiche Client 360°` : `anyOf: ["referentials:read", "customers:manage", "sales:read", "sales.invoices.read", "treasury:read"]`) |
| **Menu parent (accordéon)** | **Sécurité** | **الأمان** | • **Paramètres Société** (`/settings/company`)<br>• **Utilisateurs** (`/settings/users`)<br>• **Rôles & Permissions** (`/settings/roles`) | Affiché uniquement si l'utilisateur possède au moins une permission parmi `tenant:settings`, `fiscal_years:manage`, `users:manage`, `roles:manage` |
| **Menu parent (accordéon)** | **Paramétrage** | **الإعدادات** | • **Paramètres Généraux** (`/referentials/parameters`)<br>• **Vocabulaires** (`/referentials/vocabularies`)<br>• **Secteurs/Zones** (`/referentials/sectors`), **TVA** (`/referentials/vat`), **Catalogue Articles** (`/referentials/catalog`), **Profils de Caractéristiques** (`/referentials/characteristic-profiles`), **Tarification** (`/referentials/pricing`), **Modalités de paiement** (`/referentials/payment-terms`), **Motifs/Relances** (`/referentials/reasons-dunning`), **Catégories Clients** (`/referentials/customer-categories`), **Clients (CRUD Master Data)** (`/referentials/clients`), **Fiches Tarifs** (`/referentials/price-lists`), **Formules de pénalité** (`/referentials/penalty-formulas`) | Affiché uniquement si l'utilisateur possède au moins une permission donnant accès à l'un de ses sous-éléments actifs (`referentials:read` ou une permission `*:manage` du module `REFERENTIALS`) |

#### Règles RBAC, UX, RTL & Thème des Menus Parents
- **Visibilité conditionnelle stricte :** Un menu parent (**Sécurité** ou **Paramétrage**) n'est rendu dans le DOM que si l'utilisateur dispose d'au moins une permission donnant accès à l'un de ses sous-éléments. Si aucun sous-élément n'est autorisé, le groupe parent est totalement absent du DOM. Chaque sous-élément reste individuellement filtré par sa propre permission via `<Can>`.
- **Ouverture automatique (Deep-link) & état actif :** Si l'utilisateur accède directement à une URL enfant (ex. `/referentials/vocabularies` ou `/settings/users`), le menu parent correspondant s'ouvre automatiquement au montage/changement de route, le groupe parent reflète un état actif subtil et l'entrée enfant active est mise en surbrillance (`aria-current="page"`, `bg-primary/10 text-primary`).
- **Mode rétracté (`collapsed`) & Mobile (`Sheet`) :** Sur desktop en mode rétracté (`w-16`), la navigation reste utilisable sans perte d'accès (dépliage de la sidebar ou menu contextuel d'accès rapide sur clic d'un groupe parent). Sur mobile, la même arborescence accordéon est rendue à l'identique dans le tiroir `Sheet` (`side="start"`).
- **Conformité RTL (`dir="rtl"`) :**
  - Les chevrons/icônes d'ouverture de groupe respectent le sens de lecture (`rtl:rotate-180` pour un chevron fermé latéral, ou rotation cohérente vers le bas à l'ouverture).
  - L'alignement des libellés et l'indentation hiérarchique des sous-éléments utilisent exclusivement les propriétés logiques Tailwind (`ps-*`, `ms-*`, `pe-*`, `me-*`, `text-start`, `border-s`).
- **Conformité Dark / Light mode :** Utilisation exclusive des tokens sémantiques du Design System (`bg-card`, `bg-muted`, `bg-primary/10`, `text-foreground`, `text-muted-foreground`, `text-primary`, `border-border`) garantissant le contraste WCAG AA dans les deux thèmes.
- **Accessibilité (A11y) :** Chaque déclencheur de menu parent est un `<button type="button">` portant `aria-expanded` et `aria-controls`, navigable intégralement au clavier (`Tab`, `Enter`, `Space`).
- **Productivité de saisie commerciale :**
  - Formulaires Devis / BL / Facture / Avoir optimisés au clavier (ajout/duplication rapide de lignes).
  - Calcul instantané et récapitulatif en temps réel des totaux (`Net HT`, `FODEC`, `Base TVA`, `TVA par taux`, `Timbre Fiscal`, `Total TTC`, `Montant en lettres`) délégué exclusivement à `@repo/domain`.
  - Boutons d'action primaires (Enregistrer brouillon, Valider, Aperçu PDF) ancrés dans un header ou footer *sticky*.
- **États d'interface complets obligatoires :** Chaque vue et tableau doit implémenter explicitement les 4 états :
  1. **Loading :** Skeletons proportionnés au contenu réel.
  2. **Empty State :** Message clair + CTA primaire contextuel (si autorisé par RBAC).
  3. **Error State :** Message lisible traduit + bouton « Réessayer ».
  4. **Success :** Rendu complet des données.

### 4.2 Standard UI/UX des Champs Obligatoires (`*`) — `apps/erp-web`

Afin de garantir une lisibilité homogène et zéro ambiguïté lors de la saisie métier, tous les écrans de `apps/erp-web` respectent les règles suivantes :

- **Indicateur visuel obligatoire (`*`) — Correspondance `1:1` avec Zod / contrat API :**
  - Tout champ requis par le contrat API / schéma Zod dans un formulaire, un panneau de détails, un tiroir (`Sheet`), une modale (`Dialog`) ou un workspace plein écran **doit** afficher un astérisque rouge (`*`, classe `text-destructive`) dans son libellé.
  - Dans les **grilles de saisie tabulaires** (lignes de Devis, Commandes, BL, Factures, Avoirs, Fiches Tarifs, tranches de Modalités de paiement), les en-têtes de colonnes obligatoires doivent également afficher l'astérisque `*` selon le même standard visuel.
- **Centralisation technique & Accessibilité :**
  - Interdiction formelle d'inscrire `*` en dur dans les clés de traduction FR/AR (`locales/fr`, `locales/ar`).
  - L'astérisque est rendu exclusivement par le composant partagé `<Label required />` / `<FormLabel required />` via `<span className="text-destructive ms-1" aria-hidden="true">*</span>`, assurant un espacement logique identique en **LTR (FR)** et **RTL (AR)** ainsi qu'un contraste conforme WCAG AA en **Light / Dark mode**.
  - Chaque contrôle de saisie requis expose l'attribut `aria-required="true"`.
- **Champs conditionnellement obligatoires (temps réel) :**
  - Lorsqu'une règle métier rend un champ obligatoire de manière conditionnelle, la prop `required` (et `aria-required`) doit être évaluée **dynamiquement** afin que l'astérisque `*` apparaisse ou disparaisse immédiatement selon la saisie utilisateur :
    - `matricule_fiscal` si `type_client !== 'PHYSIQUE'`
    - `attestation_suspension_num` et `attestation_suspension_date_fin` si `regime_tva === 'SUSPENDED'`
    - `delai_apres_echeance_j` et `ordre_escalade` pour une relance automatique
    - `client_id` / `categorie_client_id` selon la portée d'une fiche tarif
    - `motif` dans les modales de rejet, déblocage ou annulation
- **Légende discrète obligatoire :**
  - Les formulaires et modales de saisie affichant au moins un champ requis doivent inclure de manière discrète (`text-xs text-muted-foreground`, astérisque en `text-destructive`) la mention `* Champs obligatoires` en français et `* حقول إلزامية` en arabe.

---

## 5. Bonnes Pratiques UI/UX — Storefront E-Commerce (`apps/storefront` — V4)

- **Mobile-first & Performance :** Interface aérée, rendu SSR Next.js, images optimisées via `next/image` avec `aspect-ratio` explicite pour prévenir tout décalage de mise en page (CLS = 0).
- **Navigation & Découverte :**
  - Header clair : logo du tenant, barre de recherche avec suggestions instantanées, menu catégories, sélecteur langue (`FR`/`AR`) et thème, bouton panier ouvrant un `Sheet` drawer.
  - Filtres catalogue (catégorie, prix, disponibilité) en colonne latérale sur desktop et dans un `Sheet` dédié sur mobile.
- **Fiche Produit :**
  - Galerie photos fluide, prix TTC en TND (`dir="ltr" tabular-nums`), badge de disponibilité stock temps réel (`Stock Disponible = Stock Physique - Stock Réservé`).
  - CTA « Ajouter au panier » proéminent avec barre *sticky* en bas d'écran sur mobile.
  - Blocs de réassurance adaptés au marché tunisien (livraison sur toute la Tunisie, paiement à la livraison COD ou carte bancaire sécurisée).
- **Tunnel Checkout sans friction (1 page) :**
  - Formulaire unique optimisé pour la Tunisie : sélection **Gouvernorat / Délégation** déclenchant le calcul automatique des frais de livraison.
  - Choix clair du mode de paiement : **COD** vs passerelles tunisiennes (**ClicToPay**, **Konnect**, **Flouci**, **Paymee**).
  - Récapitulatif transparent (sous-total, frais de livraison, total TTC) visible en permanence avant confirmation.
