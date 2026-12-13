# Isolation Multi-Tenant & Database-per-Service

## 1. Principe Database-per-Service

Chaque microservice persistant possède son **propre schéma PostgreSQL** (ou base logique dédiée), son propre utilisateur PostgreSQL aux droits restreints à ce schéma et son **propre client Prisma** :

| Microservice | Schéma PostgreSQL | Accès autorisé |
| :--- | :--- | :--- |
| `apps/auth-service` | `auth` | Lecture/écriture sur `auth.*` uniquement |
| `apps/commercial-service` | `commercial` | Lecture/écriture sur `commercial.*` uniquement |
| `apps/audit-service` | `audit` | Lecture/écriture sur `audit.*` uniquement |

- **Interdiction absolue :** Aucun microservice ne peut exécuter de requête SQL, de vue ou de jointure vers le schéma d'un autre microservice.
- Aucun package `@repo/db` partagé n'est autorisé ; chaque service gère ses propres migrations dans `apps/<service>/prisma/`.

---

## 2. Isolation Logique par `tenant_id`

- **Colonne obligatoire :** Toute table métier (clients, articles, taxes, devis, BL, factures, avoirs, règlements, séquences, utilisateurs, rôles, journaux d'audit) possède une colonne `tenant_id` (UUID, `NOT NULL`).
- **Indexation obligatoire :** `tenant_id` doit être indexé sur chaque table métier, idéalement en **première colonne des index composites** (ex. `(tenant_id, invoice_number)`, `(tenant_id, created_at)`).
- **Filtrage systématique :** Toute requête Prisma (`findMany`, `findFirst`, `findUnique`, `updateMany`, `deleteMany`, requêtes brutes) sur une table métier doit inclure `where: { tenant_id }` issu du contexte de requête.

---

## 3. Propagation Sécurisée du Contexte Tenant

### Flux ERP Back-Office (`apps/erp-web`)
1. Le client envoie son JWT d'accès (`Authorization: Bearer <token>`).
2. `api-gateway` valide la signature et l'expiration du JWT, extrait `tenant_id` et `sub` (`user_id`), génère ou propage un `correlation_id`.
3. `api-gateway` écrase/injecte les headers internes sécurisés vers les services aval :
   - `x-tenant-id`
   - `x-user-id`
   - `x-correlation-id`
4. Les services aval lisent **exclusivement** `x-tenant-id` et rejettent (`401`/`403`) toute requête métier dépourvue de ce header.

### Flux E-Commerce Storefront (`apps/storefront` — V4)
1. Le `tenant_id` (et le `store_id`) est résolu côté `api-gateway` / Nginx exclusivement à partir du header HTTP `Host` (nom de domaine / sous-domaine de la boutique).
2. `api-gateway` injecte le `x-tenant-id` résolu vers `commercial-service`.

### Règle de zéro confiance côté client
- **Interdiction absolue** de lire ou de faire confiance à un `tenant_id` fourni dans le corps JSON (`req.body.tenant_id`), les paramètres d'URL (`req.params`) ou les query strings (`req.query`) envoyés par un client.
- Les headers `x-tenant-id` et `x-user-id` envoyés depuis l'extérieur sont systématiquement **supprimés (stripped)** par Nginx / `api-gateway` avant réinjection.

---

## 4. Exigence Obligatoire de Tests Cross-Tenant

Chaque endpoint métier créé ou modifié (dans `auth-service`, `commercial-service`, `audit-service`) doit disposer d'au moins **un test automatisé d'isolation cross-tenant** vérifiant :

1. **Lecture isolée :** Un utilisateur authentifié du `Tenant A` demandant une ressource (par ID ou en liste) appartenant au `Tenant B` ne reçoit **aucune donnée** du `Tenant B` (retour `404 Not Found` ou `403 Forbidden` sur accès direct par ID, liste filtrée strictement sur `Tenant A`).
2. **Écriture isolée :** Toute tentative de modification, validation, création d'avoir ou suppression par `Tenant A` sur une ressource de `Tenant B` échoue (`404`/`403`) et laisse la ressource de `Tenant B` strictement inchangée en base.
3. **Usurpation ignorée :** L'envoi explicite de `tenant_id: <Tenant B>` dans le body ou les query params par `Tenant A` est ignoré ou rejeté.
