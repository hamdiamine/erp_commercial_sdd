# Spécification Fonctionnelle & Technique — 01 : Tenants, Authentification & RBAC

- **Phase :** Phase 1 (MVP)
- **Services impactés :** `apps/api-gateway`, `apps/auth-service`, `apps/audit-service`, `apps/erp-web`
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml)
- **Références architecture :** [auth-security.md](../../../01-architecture/auth-security.md), [multi-tenant-isolation.md](../../../01-architecture/multi-tenant-isolation.md), [ui-i18n-theming.md](../../../01-architecture/ui-i18n-theming.md), [design-system.md](../../../01-architecture/design-system.md)

---

## 1. Objectif

Fournir le socle multi-tenant, l'authentification sécurisée (JWT minimaliste + Refresh Token rotatif), la gestion des exercices fiscaux, la gestion des utilisateurs/rôles/permissions RBAC avec invalidation temps réel via Kafka/Redis, l'audit asynchrone dans `audit-service` et les écrans Back-Office correspondants dans `apps/erp-web`.

---

## 2. Modèle de Données (`apps/auth-service` uniquement — `auth_db`)

Toutes les entités rattachées à une société portent une colonne `tenant_id` (`UUID`, `NOT NULL`, indexée en tête d'index composite). Aucune autre base de microservice n'accède directement à ces tables (*Database-per-Service*).

### 2.1 `Tenant`
| Champ | Type | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `company_name` | `VARCHAR(180)` | `NOT NULL` (Raison sociale) |
| `tax_id` | `VARCHAR(32)` | `NOT NULL`, unique — Matricule Fiscal tunisien (MF, ex. `1234567/A/M/000`) |
| `rne_number` | `VARCHAR(32)` | Nullable — Numéro RNE |
| `bank_rib` | `VARCHAR(20)` | Nullable — RIB tunisien à 20 chiffres (`^\d{20}$`) |
| `address` | `TEXT` | Nullable |
| `logo_url` | `TEXT` | Nullable |
| `default_currency` | `VARCHAR(3)` | `NOT NULL`, défaut `'TND'` |
| `status` | `ENUM` | `ACTIVE` \| `SUSPENDED`, défaut `ACTIVE` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

### 2.2 `FiscalYear` (Exercice fiscal)
| Champ | Type | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, FK → `Tenant.id`, indexé |
| `label` | `VARCHAR(32)` | `NOT NULL` (ex. `2026`), unique sur `(tenant_id, label)` |
| `start_date` | `DATE` | `NOT NULL` |
| `end_date` | `DATE` | `NOT NULL`, contrainte `end_date > start_date` |
| `status` | `ENUM` | `OPEN` \| `CLOSED`, défaut `OPEN` |
| `is_default` | `BOOLEAN` | `NOT NULL`, défaut `false`. **Contrainte :** un seul exercice `is_default = true` par `tenant_id` (index partiel unique `WHERE is_default = true`), et un exercice par défaut doit être `OPEN`. |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

### 2.3 `User`
| Champ | Type | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, FK → `Tenant.id`, indexé |
| `email` | `VARCHAR(255)` | `NOT NULL`, normalisé en minuscules, unique sur `(tenant_id, email)` |
| `password_hash` | `TEXT` | `NOT NULL` — hashé exclusivement avec **Argon2id** |
| `first_name` | `VARCHAR(100)` | `NOT NULL` |
| `last_name` | `VARCHAR(100)` | `NOT NULL` |
| `preferred_language` | `ENUM` | `fr` \| `ar`, défaut `fr` |
| `is_active` | `BOOLEAN` | `NOT NULL`, défaut `true` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

### 2.4 `Role`, `Permission`, `RolePermission` & `UserRole`
- **`Role` :** `id`, `tenant_id` (`NOT NULL`, indexé), `code` (`VARCHAR(64)`, unique sur `(tenant_id, code)`), `name`, `is_system` (`BOOLEAN`, empêche la suppression des rôles prédéfinis).
- **`Permission` :** `id`, `code` (`VARCHAR(64)`, unique global), `category` (`MENU` | `ACTION`), `description`.
- **`RolePermission` :** `(role_id, permission_id)` PK composite.
- **`UserRole` :** `(user_id, role_id)` PK composite (les deux appartenant impérativement au même `tenant_id`).

#### Rôles prédéfinis créés à l'initialisation de chaque Tenant
| Rôle | Code | Permissions par défaut |
| :--- | :--- | :--- |
| **Admin Société** | `ADMIN_TENANT` | Toutes les permissions du tenant (`menu:dashboard`, `menu:sales`, `menu:referentials`, `menu:settings`, `users:manage`, `roles:manage`, `tenant:settings`, `fiscal_years:manage`, `audit:read`) |
| **Commercial** | `COMMERCIAL` | `menu:dashboard`, `menu:sales`, `menu:referentials` |
| **Financier / Comptable** | `FINANCIER` | `menu:dashboard`, `menu:sales`, `menu:referentials`, `audit:read` |
| **Lecture seule** | `READ_ONLY` | `menu:dashboard` |

### 2.5 `RefreshToken`
| Champ | Type | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL`, FK → `User.id`, indexé |
| `tenant_id` | `UUID` | `NOT NULL`, FK → `Tenant.id`, indexé |
| `token_hash` | `VARCHAR(128)` | `NOT NULL`, unique — empreinte SHA-256 du token opaque (jamais stocké en clair) |
| `family_id` | `UUID` | `NOT NULL`, indexé — identifiant de la chaîne de rotation pour détection de vol |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` (durée de vie : 7 jours) |
| `revoked_at` | `TIMESTAMPTZ` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |

### 2.6 Persistance côté `apps/audit-service` (`audit_db`)
- Table `audit_logs` : `id`, `event_id` (`UUID`, unique — clé d'idempotence), `event_type`, `event_version`, `tenant_id` (nullable, indexé), `user_id` (nullable, indexé), `correlation_id`, `payload` (`JSONB`), `occurred_at`, `received_at`.

---

## 3. Flux Métier & Sécurité

### 3.1 Provisionnement d'un Tenant (Bootstrap / Seed initial)
- Exécuté via un script de seed / commande d'administration plateforme (Super-Admin) dans une transaction atomique sur `auth_db` :
  1. Crée le `Tenant` (`status = ACTIVE`, `default_currency = TND`).
  2. Crée l'exercice fiscal courant (`OPEN`, `is_default = true`).
  3. Crée les 4 rôles prédéfinis (`ADMIN_TENANT`, `COMMERCIAL`, `FINANCIER`, `READ_ONLY`) et associe leurs permissions par défaut.
  4. Crée le premier utilisateur administrateur (mot de passe hashé Argon2id) et lui assigne `ADMIN_TENANT`.
  5. Publie l'événement `auth.tenant.created` sur `auth.events`.

### 3.2 Login (`POST /api/auth/login`)
1. Reçoit `email`, `password` (et `tenant_tax_id` optionnel si un même email existe dans plusieurs sociétés ; si un seul compte actif correspond à l'email, résolution directe).
2. Vérifie l'existence de l'utilisateur, son statut `is_active = true`, le statut du tenant `ACTIVE` et le hash Argon2id.
3. **En cas d'échec :** retourne `401 Unauthorized` avec un message générique sans jamais révéler si l'email existe ou si le mot de passe est erroné. Publie `auth.user.login_failed` (`INVALID_CREDENTIALS` | `ACCOUNT_LOCKED` | `TENANT_SUSPENDED`) sur `auth.events`.
4. **En cas de succès :**
   - Émet un **Access Token JWT minimaliste** (durée de vie : `15 min`, taille strictement `< 500 octets`, **aucune permission dans le payload**) :
     `{ sub, tenant_id, roles, jti, iat, exp }`.
   - Génère un **Refresh Token opaque** (256 bits aléatoires), persiste son `token_hash` avec une nouvelle `family_id`, et le renvoie dans un cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/auth/refresh`.
   - Publie `auth.user.logged_in` sur `auth.events`.

### 3.3 Rotation Refresh Token & Détection de Vol (`POST /api/auth/refresh`)
1. Lit le cookie Refresh Token et calcule son `token_hash`.
2. Si le token est inconnu ou expiré → `401 Unauthorized` et effacement du cookie.
3. **Détection de réutilisation :** Si le token existe mais possède déjà `revoked_at IS NOT NULL`, `auth-service` révoque immédiatement **tous les tokens actifs de la même `family_id`**, efface le cookie et retourne `401 Unauthorized`.
4. **Rotation valide :** Dans une transaction, marque le token courant `revoked_at = NOW()`, crée un nouveau `RefreshToken` avec la même `family_id`, émet un nouvel Access Token JWT minimaliste et pose le nouveau cookie.

### 3.4 Logout (`POST /api/auth/logout`)
- Révoque le `RefreshToken` présent dans le cookie (`revoked_at = NOW()`), efface le cookie côté réponse et retourne `204 No Content`.

### 3.5 Profil & Permissions (`GET /api/auth/me`)
- Authentifié via Bearer JWT (sans permission spécifique requise autre qu'être connecté).
- Retourne dans le corps JSON : informations utilisateur, résumé du tenant courant, codes `roles[]` et tableau complet `permissions[]`.

### 3.6 Résolution RBAC & Invalidation Temps Réel (`api-gateway` + Redis + Kafka)
- Pour chaque route protégée, `api-gateway` :
  1. Supprime tout header interne entrant (`x-tenant-id`, `x-user-id`, `x-correlation-id`) provenant de l'extérieur.
  2. Valide la signature et l'expiration du JWT.
  3. Lit les permissions dans Redis sous la clé `perms:{tenant_id}:{user_id}` (TTL `15 min`).
  4. En cas de *cache miss*, appelle l'endpoint interne `GET /internal/users/:userId/permissions` de `auth-service` (filtré par `tenant_id`), puis met en cache dans Redis.
  5. Vérifie la présence de la permission requise pour la route ; retourne `403 Forbidden` si absente.
  6. Injecte `x-tenant-id`, `x-user-id`, `x-correlation-id` et relaie la requête au microservice aval.
- **Invalidation temps réel :**
  - Toute modification de rôle d'un utilisateur (`PUT /api/users/{id}/roles`), de permissions d'un rôle (`PUT /api/roles/{id}/permissions`) ou désactivation d'un utilisateur (`PATCH /api/users/{id}`) publie immédiatement `auth.permissions.updated` sur `auth.events` avec `affected_user_ids[]`.
  - `api-gateway` consomme `auth.permissions.updated` et exécute `DEL perms:{tenant_id}:{user_id}` pour chaque utilisateur affecté.

### 3.7 Gestion Société, Exercices Fiscaux, Utilisateurs & Rôles
- **Isolation stricte :** Toutes les opérations lisent `tenant_id` exclusivement depuis le header interne `x-tenant-id`. Tout `tenant_id` envoyé dans le body ou les query params est ignoré/rejeté.
- **Paramètres Société :** `GET /api/tenants/current` (lecture), `PATCH /api/tenants/current` (requiert `tenant:settings`). Validation du format MF et RIB (20 chiffres).
- **Exercices Fiscaux :** `GET /api/fiscal-years`, `POST /api/fiscal-years` (requiert `fiscal_years:manage`). Si `is_default: true`, bascule atomiquement les autres exercices du tenant à `is_default: false`.
- **Utilisateurs :** `GET /api/users`, `POST /api/users`, `PATCH /api/users/{id}`, `PUT /api/users/{id}/roles` (requièrent `users:manage`). Interdiction pour un admin de désactiver son propre compte ou de retirer le dernier `ADMIN_TENANT` actif du tenant.
- **Rôles :** `GET /api/roles` (requiert `roles:manage` ou `users:manage`), `PUT /api/roles/{id}/permissions` (requiert `roles:manage`). Interdiction de retirer `roles:manage` ou `users:manage` au rôle système `ADMIN_TENANT`.

### 3.8 Audit Asynchrone (`audit-service`)
- `audit-service` consomme `auth.events` (`auth.user.logged_in`, `auth.user.login_failed`, `auth.tenant.created`, `auth.permissions.updated`).
- Déduplication idempotente obligatoire sur `event_id` (contrainte `UNIQUE(event_id)`).
- Aucun appel HTTP synchrone de `auth-service` vers `audit-service`.

---

## 4. Spécification des Écrans Front ERP (`apps/erp-web`)

Tous les écrans respectent strictement [06-ui-i18n-theming.md](../../../../.agent/rules/06-ui-i18n-theming.md) (zéro texte en dur, propriétés logiques Tailwind, tokens sémantiques, isolation `dir="ltr"` + `tabular-nums`, 4 états UI).

### 4.1 Authentification & Hook `usePermissions()`
- Access Token conservé uniquement en mémoire (React state / client HTTP). **Interdiction** de stocker l'Access Token ou `permissions[]` dans `localStorage` ou `sessionStorage`.
- Refresh automatique silencieux sur `401` via `POST /api/auth/refresh` (cookie `HttpOnly` envoyé avec `credentials: "include"`).
- `usePermissions()` s'appuie sur TanStack React Query (`queryKey: ["auth", "me"]` → `GET /api/auth/me`).
- Composant déclaratif `<Can permission="..." fallback={null}>` filtrant l'affichage des entrées de sidebar et des boutons d'action.

### 4.2 Page `/login`
- Carte centrée conforme au Design System avec switch **FR / AR** et toggle **Clair / Sombre / Système** dans l'en-tête.
- Formulaire `react-hook-form` + `zod` (email, mot de passe) avec validation inline traduite (`errors:*`).
- Affichage d'un message d'erreur générique traduit en cas de `401` (aucune fuite d'information).
- Redirection vers `/` après connexion réussie et synchronisation de la langue utilisateur (`preferred_language`).

### 4.3 Écran Paramètres Société & Exercices Fiscaux (`/settings/company`)
- Accessible via la sidebar uniquement si `<Can permission="tenant:settings">` ou `<Can permission="fiscal_years:manage">`.
- **Section Société :** Formulaire d'édition raison sociale, MF (`dir="ltr" tabular-nums`), RNE (`dir="ltr" tabular-nums`), RIB (`dir="ltr" tabular-nums`), adresse, logo.
- **Section Exercices Fiscaux :** Tableau listant les exercices (`label`, `start_date`, `end_date`, badge statut `OPEN` Emerald / `CLOSED` secondaire, badge exercice par défaut) + dialogue de création d'exercice fiscal.
- Implémente les 4 états : *Loading (Skeleton)*, *Empty State*, *Error State (Réessayer)*, *Success*.

### 4.4 Écran Gestion des Utilisateurs & Rôles (`/settings/users`)
- Entrée de menu et bouton « Nouvel utilisateur » protégés par `<Can permission="users:manage">`.
- Onglet **Utilisateurs :** Tableau `@tanstack/react-table` (nom, email en `dir="ltr"`, rôles en `Badge`, statut actif/inactif), tiroir `Sheet` de création/édition et d'attribution des rôles.
- Onglet **Rôles & Permissions :** Protégé par `<Can permission="roles:manage">`, sélection d'un rôle et édition de sa matrice de permissions (menus + actions) avec confirmation `AlertDialog` avant sauvegarde.
- Notifications non bloquantes via `Sonner` après chaque mutation.
