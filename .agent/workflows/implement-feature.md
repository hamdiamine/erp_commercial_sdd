# Workflow — Implémentation d'une Fonctionnalité (SDD)

Toute nouvelle fonctionnalité ou évolution métier doit exécuter cette boucle en **6 étapes strictes**, dans l'ordre, sans sauter d'étape.

## Étape 1 — Lecture & Contexte
- Lire `AGENTS.md` et l'ensemble des règles dans `.agent/rules/`.
- Lire `spec.md` et `acceptance.md` de la fonctionnalité ciblée dans `specs/03-features/`.
- Lire les règles métier concernées dans `specs/02-domain-rules/` et les contrats existants dans `specs/04-contracts/`.
- En cas de contradiction ou d'ambiguïté, **stopper** et demander la mise à jour de la spécification avant de poursuivre.

## Étape 2 — Planification & Validation
- Rédiger un plan technique couvrant :
  1. Microservices impactés (`api-gateway`, `auth-service`, `commercial-service`, `audit-service`).
  2. Migrations Prisma par service (respectant *Database-per-Service* et `tenant_id`).
  3. Événements Kafka à publier/consommer (`specs/04-contracts/kafka-events.yaml` et `@repo/events`).
  4. Routes API (`openapi-erp-v1.yaml` ou `openapi-storefront-v4.yaml`).
  5. Impacts UI (`apps/erp-web` et/ou `apps/storefront`).
  6. Liste des tests à produire (unitaires, cross-tenant, contrats, acceptation).
- **Attendre la validation explicite** avant toute écriture de code.

## Étape 3 — Contrats & Données
- Mettre à jour les contrats dans `specs/04-contracts/` (OpenAPI, `kafka-events.yaml`, vecteurs de test JSON si applicable).
- Mettre à jour les types/schémas partagés dans `@repo/events` et `@repo/domain`.
- Mettre à jour les schémas Prisma des services concernés et générer les clients (`pnpm --filter @repo/<service> prisma migrate dev` / `prisma generate`).

## Étape 4 — Tests d'abord
- Écrire les tests unitaires du domaine (moteur fiscal TN en millimes, règles métier pures dans `@repo/domain`).
- Écrire les tests d'isolation multi-tenant (Tenant A vs Tenant B) pour chaque nouvel endpoint.
- Écrire les tests d'intégration (contrats API, publication/consommation Kafka idempotente) et les scénarios dérivés de `acceptance.md`.

## Étape 5 — Implémentation
- Implémenter le code minimal, typé (`strict: true`) et conforme aux règles `.agent/rules/*` jusqu'à ce que l'ensemble des tests passe.
- Vérifier l'absence de formule fiscale hors `@repo/domain`, l'absence d'accès inter-bases et l'absence d'appel synchrone vers `audit-service`.

## Étape 6 — Vérification & Clôture
- Exécuter la suite complète de vérification :
  ```bash
  pnpm test
  pnpm typecheck
  pnpm lint
  ```
- Ne clôturer la tâche que lorsque toutes les vérifications passent sans erreur et que tous les critères de `acceptance.md` sont satisfaits.
