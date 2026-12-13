# Workflow — Vérification de la Stack Locale (SDD)

Ce workflow documente la procédure standard pour démarrer l'ensemble de la stack locale (infrastructure Docker, bases Prisma, topics Kafka, seed démo, microservices et Back-Office ERP) et valider son bon fonctionnement de bout en bout.

---

## Prérequis
1. **Docker** (Docker Desktop ou Docker Engine) démarré.
2. **Dépendances installées** via `pnpm install`.
3. **Fichier `.env` racine** initialisé depuis `.env.example` :
   ```bash
   cp .env.example .env
   ```
   > En développement local HTTP, conservez `COOKIE_SECURE=false` et `CORS_ORIGIN=http://localhost:5173` afin que le cookie Refresh `HttpOnly` soit accepté entre `erp-web` (`:5173`) et `api-gateway` (`:3000`).

---

## Étape 1 — Démarrage complet (`pnpm stack:up`)

Lancez l'intégralité de la stack en une seule commande :

```bash
pnpm stack:up
```

Cette commande enchaîne automatiquement :
1. **`pnpm infra:up`** (`docker compose up -d --wait`) : démarre PostgreSQL 16 (`:5432`), Redis 7 (`:6379`) et Apache Kafka KRaft (`:9092`) et attend les healthchecks.
2. **`pnpm db:setup`** :
   - génère les clients Prisma (`auth-service`, `commercial-service`, `audit-service`),
   - applique les migrations Prisma (`prisma migrate deploy`) par microservice,
   - crée de façon idempotente les topics Kafka (`auth.events`, `auth.events.dlt`, `commercial.events`, `commercial.events.dlt`),
   - exécute le seed idempotent de `auth-service` (`upsert` du catalogue de permissions V1, tenant démo, exercice fiscal, rôle Admin système et utilisateur Admin) et affiche les identifiants de démonstration dans la console.
3. **`pnpm dev`** : démarre en parallèle tous les `apps/*` (`api-gateway`, `auth-service`, `commercial-service`, `audit-service`, `erp-web`) avec préfixes de logs lisibles.

### Garde-fou Kafka KRaft & Santé Infrastructure (`docker-compose.yml`)
- **Interdiction de `0.0.0.0` dans les listeners Kafka KRaft :** Ne jamais utiliser `0.0.0.0` dans `KAFKA_LISTENERS` (Apache Kafka 3.9.0 KRaft échoue dans `StorageTool` si le listener `CONTROLLER` contient `0.0.0.0`). Utiliser impérativement `KAFKA_LISTENERS: PLAINTEXT://:9092,CONTROLLER://:9093`, `KAFKA_CONTROLLER_QUORUM_VOTERS: 1@localhost:9093` et `KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://localhost:9092`.
- **Critère de santé obligatoire :** L'exécution de `pnpm infra:up` (`docker compose up -d --wait`) doit impérativement faire passer **tous** les conteneurs (`erp-postgres`, `erp-redis`, `erp-kafka`) à l'état `healthy` avant toute étape suivante.

### Commandes granulaires utiles
| Commande | Rôle |
| :--- | :--- |
| `pnpm infra:up` | Démarre l'infrastructure Docker et attend les healthchecks. |
| `pnpm infra:down` | Arrête et supprime les conteneurs Docker (conserve les volumes). |
| `pnpm db:setup` | Rejoue génération Prisma, migrations, topics Kafka et seed (idempotent). |
| `pnpm dev` | Lance uniquement les applications `apps/*` en parallèle. |

---

## Étape 2 — Smoke Tests (`pnpm test:smoke`)

Dans un **second terminal**, une fois les services à l'écoute, exécutez :

```bash
pnpm test:smoke
```

Le script `scripts/smoke-test.ts` valide automatiquement :
- `GET http://localhost:3000/health` (`api-gateway`)
- `GET http://localhost:3001/health` (`auth-service`)
- `GET http://localhost:3002/health` (`commercial-service`)
- `GET http://localhost:3003/health` (`audit-service`)
- `POST http://localhost:3000/api/auth/login` (compte Admin démo → JWT d'accès + cookie Refresh `HttpOnly` + en-têtes CORS `Access-Control-Allow-Credentials: true`)
- `GET http://localhost:5173/` (`erp-web` répond en `200 OK` HTML)

---

## Étape 3 — Vérifications Qualité SDD

Avant de clôturer toute tâche d'implémentation, exécutez également la suite complète :

```bash
pnpm test
pnpm typecheck
pnpm lint
```
