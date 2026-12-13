# Règle 06 — UI, Internationalisation (i18n), RTL & Thème

## 1. Zéro texte en dur
- Interdiction absolue d'écrire du texte visible utilisateur en dur dans le JSX/TSX (`apps/erp-web`, `apps/storefront`, `packages/ui`).
- Tout label, bouton, titre, placeholder, infobulle, message de validation Zod ou notification toast doit référencer une clé de traduction i18n explicite.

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
- Respecter systématiquement le contraste **WCAG AA** (clair et sombre), la navigation complète au clavier (focus visible, ordre logique, échappement des modales/tiroirs) et les attributs ARIA (`aria-label`, `aria-invalid`, `aria-describedby`, `role`).
