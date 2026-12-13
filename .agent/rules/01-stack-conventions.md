# Règle 01 — Stack Technique & Conventions Monorepo

## Outillage & Langage
- **Gestionnaire de paquets :** Monorepo `pnpm workspaces` exclusivement. Interdiction formelle d'utiliser `npm` ou `yarn`.
- **TypeScript strict :** `strict: true` activé sur l'ensemble du dépôt. Interdiction d'utiliser `any` sans justification explicite documentée.

## Architecture des Applications (`apps/`)
- **Microservices Backend (Node.js, TypeScript, Prisma ORM, PostgreSQL) :**
  - `apps/api-gateway` : Point d'entrée unique, routage, rate-limiting, validation JWT et injection du contexte.
  - `apps/auth-service` : Authentification, tenants, utilisateurs, profils et droits (RBAC).
  - `apps/commercial-service` : Core Commercial (référentiels, ventes, fiscalité TN, achats, stock, trésorerie).
  - `apps/audit-service` : Audit et mouchard (consommation asynchrone Kafka).
- **Frontend ERP (`apps/erp-web`) :** React 19, TypeScript, TanStack React Query pour tout état serveur, Tailwind CSS, shadcn/ui.
- **Frontend E-Commerce V4 (`apps/storefront`) :** Next.js (App Router / SSR pour le SEO), React, TypeScript, Tailwind CSS, shadcn/ui.

## Packages Partagés (`packages/`)
- `@repo/fiscal-tn` : Moteur de calcul fiscal tunisien pur (millimes, remises, FODEC, TVA, suspension TVA, Timbre fiscal, avoirs), sans dépendance runtime, utilisable à l'identique côté backend (`commercial-service`) et frontend (`erp-web`), ré-exportable par `@repo/domain`.
- `@repo/domain` : Types métier partagés et règles de domaine transverses (peut ré-exporter `@repo/fiscal-tn`).
- `@repo/events` : Contrats, schémas et enveloppes d'événements Kafka.
- `@repo/ui` : Composants shadcn/ui partagés entre les frontends.
- Interdiction de créer un package Prisma partagé entre microservices (cf. règle `04-microservices-kafka.md`).

## Architecture modulaire Backend (Obligatoire sur tous les microservices)

1. **Séparation `app.ts` et `server.ts` :**
   - `src/app.ts` configure uniquement l'application HTTP (middlewares globaux, parseur JSON, `correlation_id`, montage des routes des modules, `errorHandler`) et exporte l'instance `app`. Il n'appelle jamais `.listen()` et ne contient aucune logique métier ni définition directe de route métier.
   - `src/server.ts` importe `app`, initialise les connexions (Prisma, Kafka, Redis), lance l'écoute réseau et gère l'arrêt propre (`graceful shutdown`).

2. **Organisation par module métier (`src/modules/<module>/`) :**
   Chaque microservice (`api-gateway`, `auth-service`, `commercial-service`, `audit-service`) suit strictement cette arborescence :
   - `src/app.ts` & `src/server.ts`
   - `src/middlewares/` (gestion d'erreurs globale, validation Zod, extraction du contexte tenant)
   - `src/lib/` (clients Prisma, Kafka, Redis, logger)
   - `src/modules/<module>/` contenant 5 fichiers aux responsabilités strictes :
     - `<module>.schema.ts` : schémas de validation Zod des entrées (`body`, `params`, `query`).
     - `<module>.route.ts` : déclare les routes HTTP, attache les middlewares (validation Zod, RBAC) et délègue au contrôleur. **Interdiction :** aucune logique métier, aucun appel Prisma. Toutes les routes sont référencées dans `app.ts`.
     - `<module>.controller.ts` : extrait les données HTTP (`req.body`, `req.params`, headers `x-tenant-id`/`x-user-id`), appelle **uniquement** `<module>.service.ts` et renvoie le statut HTTP et le JSON. **Interdiction :** aucun appel Prisma, aucune règle métier, aucune publication Kafka.
     - `<module>.service.ts` : contient la logique métier, l'orchestration, la publication des événements Kafka et les appels aux repositories. **Interdiction :** 100 % agnostique de HTTP (ne doit jamais importer ni manipuler `req` ou `res`) et **aucun appel Prisma direct**.
     - `<module>.repository.ts` : **couche d'accès aux données exclusive** contenant uniquement les requêtes Prisma du module, systématiquement filtrées par `tenant_id` (sauf catalogue global `Permission` ou résolution login).
