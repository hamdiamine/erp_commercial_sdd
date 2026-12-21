# Règle 06 — UI, Internationalisation (i18n), RTL & Thème

## 1. Zéro texte en dur
- Interdiction absolue d'écrire du texte visible utilisateur en dur dans le JSX/TSX (`apps/erp-web`, `apps/storefront`, `packages/ui`).
- Tout label, bouton, titre, placeholder, infobulle, message de validation Zod ou notification toast doit référencer une clé de traduction i18n explicite.
- **Zéro `*` dans les fichiers i18n :** Interdiction formelle d'écrire un astérisque `*` en dur dans les clés de traduction FR/AR (`locales/fr`, `locales/ar`). L'indicateur de champ obligatoire est rendu exclusivement par le composant partagé (`<Label required />` / `<FormLabel required />`).

## 2. Propriétés logiques Tailwind obligatoires (Support RTL / LTR)
- Interdiction absolue des classes directionnelles physiques :
  - ❌ `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`, `text-right`, `rounded-l-*`, `rounded-r-*`
- Utilisation **exclusive** des propriétés logiques CSS / Tailwind :
  - ✅ `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `rounded-s-*`, `rounded-e-*`
- Toute icône directionnelle (flèche, chevron, retour, pagination) doit appliquer `rtl:rotate-180`.

## 3. Isolation LTR des données structurées
- Les données numériques et identifiants structurés doivent **toujours** être encapsulés avec `dir="ltr"` et la classe `tabular-nums` afin d'empêcher toute inversion visuelle en mode Arabe (`dir="rtl"`) :
  - Montants en TND à 3 décimales (ex. `1 250,500 TND`)
  - Numéros de documents légaux (ex. `FAC-2026-0001`, `AV-2026-0003`)
  - Matricules Fiscaux (MF), numéros RNE et RIB (20 chiffres)
  - Adresses email et numéros de téléphone

## 4. Tokens sémantiques obligatoires (Mode Clair / Sombre)
- Interdiction absolue des couleurs Tailwind statiques en dur pour les surfaces, textes et bordures (`bg-white`, `bg-gray-100`, `bg-slate-900`, `text-black`, `border-gray-200`).
- Utiliser exclusivement les tokens sémantiques shadcn/ui définis dans le Design System :
  - `bg-background`, `bg-card`, `bg-muted`, `bg-secondary`, `bg-primary`, `bg-destructive`
  - `text-foreground`, `text-muted-foreground`, `text-primary-foreground`, `text-destructive-foreground`
  - `border-border`, `ring-ring`

## 5. Primitives UI & Accessibilité
- Utiliser exclusivement les composants de `@repo/ui` (shadcn/ui + primitives Radix) et les icônes `lucide-react`.
- Respecter systématiquement le contraste **WCAG AA** (clair et sombre), la navigation complète au clavier (focus visible, ordre logique, échappement des modales/tiroirs) et les attributs ARIA (`aria-label`, `aria-required`, `aria-invalid`, `aria-describedby`, `role`).

## 6. Indication des Champs Obligatoires (`*`) & Checklist Formulaire (`apps/erp-web`)
- **Correspondance stricte `1:1` avec le contrat API / schéma Zod :** Tout champ requis par le contrat API ou le schéma Zod dans un formulaire, un panneau de détails, un tiroir (`Sheet`), une modale (`Dialog`) ou un workspace plein écran **doit** afficher un astérisque rouge (`*`, classe `text-destructive`) dans son libellé.
- **Grilles de saisie tabulaires :** Dans toutes les grilles de saisie (lignes de Devis, Commandes, BL, Factures, Avoirs, Fiches Tarifs, tranches de Modalités de paiement), les en-têtes de colonnes obligatoires doivent également afficher l'astérisque `*` via le même mécanisme centralisé.
- **Rendu centralisé & Accessibilité :**
  - L'astérisque est rendu exclusivement par `<Label required />` ou `<FormLabel required />` (ex. `<span className="text-destructive ms-1" aria-hidden="true">*</span>`), garantissant un espacement logique cohérent en **LTR (FR)** comme en **RTL (AR)** et en **Light / Dark mode**.
  - Tout champ de saisie correspondant expose `aria-required="true"` (ou `aria-required={isRequired}` lorsqu'il est conditionnel).
- **Champs conditionnellement obligatoires :** Lorsqu'un champ devient requis selon une règle métier dynamique (ex. `matricule_fiscal` si `type_client !== 'PHYSIQUE'`, `attestation_suspension_num` et `attestation_suspension_date_fin` si `regime_tva === 'SUSPENDED'`, `delai_apres_echeance_j` et `ordre_escalade` pour une relance automatique, `client_id` / `categorie_client_id` selon la portée d'une fiche tarif, `motif` dans les modales de rejet/déblocage/annulation), la prop `required` (et `aria-required`) doit être évaluée **dynamiquement** afin que l'astérisque `*` apparaisse et disparaisse en temps réel.
- **Légende discrète :** Tout formulaire ou modale comportant au moins un champ requis affiche de manière discrète la mention `* Champs obligatoires` (AR : `* حقول إلزامية`) via une clé i18n du namespace `common` (avec l'astérisque stylé en `text-destructive`).

### Checklist obligatoire avant clôture d'une page, modale, tiroir ou grille de saisie
- [ ] Correspondance `1:1` vérifiée entre chaque champ requis du schéma Zod / contrat API et la prop `required` de son `<Label>` / `<FormLabel>` (ou en-tête de colonne).
- [ ] Aucun `*` écrit en dur dans les fichiers de traduction (`locales/fr`, `locales/ar`).
- [ ] Chaque champ requis (statique ou dynamique) expose `aria-required="true"` lorsqu'il est obligatoire.
- [ ] Les champs conditionnellement obligatoires basculent dynamiquement `required` en temps réel selon l'état du formulaire.
- [ ] La légende discrète `* Champs obligatoires` / `* حقول إلزامية` est présente dès qu'au moins un champ requis existe.
- [ ] Rendu visuel vérifié en **FR (LTR)**, **AR (RTL)**, **Light mode** et **Dark mode**.
