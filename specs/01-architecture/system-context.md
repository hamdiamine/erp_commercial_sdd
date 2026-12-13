# Architecture Système & Topologie VPS Unique

## 1. Vue d'Ensemble (Docker Compose sur VPS Unique)

L'ensemble des composants tourne sur un **VPS unique** orchestré par Docker Compose, dans un réseau Docker interne privé. Seul **Nginx** est exposé sur les ports publics `80`/`443` (HTTPS).

```mermaid
flowchart TD
    UserERP["Navigateur Back-Office ERP"] -->|"HTTPS /erp & /api"| Nginx["Nginx Reverse Proxy (80/443)"]
    UserWeb["Navigateur Storefront V4"] -->|"HTTPS Host dynamique"| Nginx

    Nginx -->|Static / SPA| ErpWeb["apps/erp-web (React 19)"]
    Nginx -->|SSR V4| Storefront["apps/storefront (Next.js)"]
    Nginx -->|/api/*| Gateway["apps/api-gateway :3000"]

    Gateway -->|REST interne| AuthSvc["apps/auth-service :3001"]
    Gateway -->|REST interne| CommSvc["apps/commercial-service :3002"]
    Gateway -->|Cache RBAC / Verrous V4| Redis["Redis :6379"]

    AuthSvc -->|Schema auth| PG["PostgreSQL :5432"]
    CommSvc -->|Schema commercial| PG
    AuditSvc["apps/audit-service :3003"] -->|Schema audit| PG

    AuthSvc -->|Produce auth.events| Kafka["Apache Kafka KRaft :9092"]
    CommSvc -->|Produce commercial.events| Kafka
    Kafka -->|Consume auth.events| Gateway
    Kafka -->|Consume auth.events & commercial.events| AuditSvc
```

---

## 2. Infrastructure Partagée

| Composant | Rôle | Configuration VPS |
| :--- | :--- | :--- |
| **Nginx** | Reverse proxy HTTPS (TLS/Let's Encrypt), terminaison SSL, routage vers `erp-web`, `storefront` (V4) et `api-gateway`. | Seul service exposé sur Internet (`80`, `443`). |
| **PostgreSQL** | Persistance relationnelle. Une instance unique hébergeant des **schémas (ou bases) strictement isolés par microservice** (`auth`, `commercial`, `audit`) avec utilisateurs SQL dédiés. | Port `5432` interne uniquement. |
| **Apache Kafka (KRaft)** | Bus d'événements asynchrone en **mode KRaft** (sans Zookeeper pour limiter l'empreinte RAM sur VPS unique). | Port `9092` interne uniquement. |
| **Redis** | Cache distribué RBAC (`perms:{tenant_id}:{user_id}`) dès la **V1** ; cache catalogue et verrous anti-overselling dès la **V4**. | Port `6379` interne uniquement. |

---

## 3. Microservices Backend (Node.js / TypeScript)

| Service | Port interne par défaut | Responsabilités exactes | Base / Schéma Prisma |
| :--- | :---: | :--- | :--- |
| `apps/api-gateway` | `3000` | Point d'entrée API unique, routage interne, rate-limiting, validation signature JWT, résolution RBAC via Redis (`auth-service` en cache miss), consommation Kafka `auth.permissions.updated` pour invalidation cache, injection des headers internes (`x-tenant-id`, `x-user-id`, `x-correlation-id`). | Aucun (stateless + Redis) |
| `apps/auth-service` | `3001` | Authentification (login, hashage Argon2id/bcrypt, rotation Refresh Tokens), gestion des tenants, utilisateurs, rôles et permissions RBAC, endpoint `GET /me`, publication des événements `auth.events`. | Schéma `auth` (client Prisma dédié) |
| `apps/commercial-service` | `3002` | Core Commercial : référentiels (Clients, Articles, Taxes TN), séquences de numérotation, cycle de vente (`Devis → BL → Facture → Avoir`), appels au moteur fiscal `@repo/domain`, génération PDF légaux, règlements/lettrage, publication des événements `commercial.events` (puis achats/stock/trésorerie V2, exports V3, commandes web V4). | Schéma `commercial` (client Prisma dédié) |
| `apps/audit-service` | `3003` | Journal d'audit immuable et mouchard de sécurité : consommation asynchrone des topics `auth.events` et `commercial.events`, déduplication idempotente par `event_id`, consultation filtrée par `tenant_id`. | Schéma `audit` (client Prisma dédié) |

---

## 4. Frontends (`apps/`) & Packages Partagés (`packages/`)

- **`apps/erp-web` (V1) :** Back-Office SPA React 19, TypeScript strict, TanStack React Query, Tailwind CSS, shadcn/ui. Communique exclusivement avec `api-gateway` (`/api/*`).
- **`apps/storefront` (V4) :** Boutique publique Next.js (App Router / SSR pour le SEO), React, TypeScript strict, Tailwind CSS, shadcn/ui. Consomme exclusivement le contrat public `openapi-storefront-v4.yaml`.
- **`packages/@repo/domain` :** Moteur fiscal tunisien pur (millimes, FODEC, TVA, Timbre, suspension TVA, montant en lettres) et types métier.
- **`packages/@repo/events` :** Enveloppe Kafka standardisée et schémas de validation (alignés sur `specs/04-contracts/kafka-events.yaml`).
- **`packages/@repo/ui` :** Composants shadcn/ui partagés.

---

## 5. Règles de Communication Inter-Services

1. **Synchrone (REST / HTTP interne) :**
   - Tout trafic client passe par `Nginx → api-gateway`. Aucun microservice aval (`3001`, `3002`, `3003`) n'est exposé publiquement.
   - Seuls les appels synchrones strictement nécessaires sont autorisés (ex. `api-gateway → auth-service` sur cache miss RBAC).
   - **Interdiction absolue** d'appeler `audit-service` en HTTP synchrone depuis `commercial-service` ou `auth-service`.
2. **Asynchrone (Apache Kafka KRaft) :**
   - Utilisé pour le découplage métier, l'audit non bloquant (`audit-service`) et l'invalidation de cache RBAC temps réel (`api-gateway`).
   - Chaque message respecte l'enveloppe `@repo/events` et est traité de manière idempotente via `event_id`.
