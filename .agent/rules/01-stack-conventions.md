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
- `@repo/domain` : Moteur fiscal tunisien, types métier et règles de domaine pures.
- `@repo/events` : Contrats, schémas et enveloppes d'événements Kafka.
- `@repo/ui` : Composants shadcn/ui partagés entre les frontends.
- Interdiction de créer un package Prisma partagé entre microservices (cf. règle `04-microservices-kafka.md`).
