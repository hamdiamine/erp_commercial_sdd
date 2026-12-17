# Architecture UI — Internationalisation (i18n), RTL & Thème

## 1. Langues Supportées & Direction

| Langue | Code ISO | Direction | Statut |
| :--- | :---: | :---: | :--- |
| **Français** | `fr` | `ltr` | Langue par défaut (V1) |
| **Arabe** | `ar` | `rtl` | Support complet dès la V1 |
| **Anglais** | `en` | `ltr` | Architecture extensible (ajout par fichier de locale sans refonte) |

---

## 2. Implémentation par Application

### Back-Office ERP (`apps/erp-web` — React 19)
- **Bibliothèque :** `i18next` + `react-i18next`.
- **Découpage par namespaces :**
  - `common` : actions génériques, navigation (incluant les menus parents de la sidebar : *Sécurité* / *الأمان*, *Paramétrage* / *الإعدادات*), pagination, états vides/erreurs.
  - `auth` : connexion, sessions, profils, rôles et permissions.
  - `sales` : devis, bons de livraison, factures, avoirs, règlements.
  - `referentials` : clients, articles, catégories, paramètres société.
  - `fiscal` : TVA, FODEC, Timbre fiscal, suspension TVA, libellés légaux.
  - `errors` : messages d'erreur API et validations Zod.
- **Synchronisation DOM :** Tout changement de langue met à jour dynamiquement les attributs racine `<html lang="fr|ar" dir="ltr|rtl">` et charge la police associée (`Inter` / `IBM Plex Sans Arabic`).

### Storefront E-Commerce (`apps/storefront` — Next.js App Router SSR — V4)
- **Bibliothèque :** `next-intl`.
- **Routage localisé SEO :** Préfixe de langue explicite (`/fr/...`, `/ar/...`) avec négociation automatique au premier accès.
- **SEO multilingue :** Génération côté serveur des balises `<link rel="alternate" hreflang="fr|ar|x-default">`, balises `<title>`, `<meta name="description">` et données structurées traduites par locale.

---

## 3. Formatage Localisé (Devises & Dates)

- **Montants TND (3 décimales exactes) :**
  - Formatage d'affichage uniquement en couche présentation (ex. `1 250,500 TND`) avec séparateur de milliers, 3 décimales fixes et encapsulé dans `<span dir="ltr" className="tabular-nums">`.
  - **Règle inviolable :** Le formatage ne modifie jamais la valeur brute (`Decimal` / chaîne millimes) ni ne participe à aucun calcul (les calculs restent exclusivement dans `@repo/domain`).
- **Dates :**
  - Format lisible localisé : `JJ/MM/AAAA` en français (`fr-TN`), équivalent localisé en arabe (`ar-TN`) utilisant **obligatoirement les chiffres occidentaux (`0-9`)** (`numberingSystem: 'latn'`) pour garantir la lisibilité comptable et fiscale en Tunisie.
- **Données structurées invariantes :** MF, RNE, RIB, numéros de facture (`FAC-2026-0001`), emails et téléphones sont rendus avec `dir="ltr"` et `tabular-nums`.

---

## 4. Mode Sombre / Clair & Comportement RTL

### Gestion du Thème
- **3 états supportés :** `light`, `dark`, `system` (suit `prefers-color-scheme`).
- **Mécanisme CSS :** Application de la classe `.dark` sur la balise `<html>`.
- **Persistance & Anti-Flash (FOUC) :**
  - Préférence persistée via cookie (compatible SSR Next.js V4) ou préférence utilisateur côté compte.
  - Un script inline minimal exécuté dans `<head>` avant le premier rendu applique immédiatement `.dark` et `dir` afin d'éliminer tout flash visuel (FOUC) au chargement initial.

### Adaptation RTL des Composants & Icônes
- Mise en page construite exclusivement avec les propriétés logiques Tailwind (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `rounded-s-*`, `rounded-e-*`).
- **Miroir directionnel :** Toute icône porteuse de sens spatial (flèches de navigation, chevrons d'ouverture/fermeture d'accordéons de sidebar, icône retour, icône déconnexion/ouverture latérale) applique `rtl:rotate-180` (ou une rotation cohérente entre l'état replié et déplié).
- **Indentation hiérarchique (Sidebar / TreeView) :** Les sous-éléments des menus accordéons (**Sécurité**, **Paramétrage**) et des arborescences utilisent exclusivement des marges/bordures logiques (`ms-*`, `ps-*`, `border-s`) et un alignement `text-start` afin de s'inverser proprement en mode arabe (`dir="rtl"`).
- Les composants Radix (`Sheet`, `DropdownMenu`, `Popover`, `Select`) reçoivent la direction active via `<DirectionProvider dir={dir}>` afin d'inverser automatiquement les animations et alignements.
