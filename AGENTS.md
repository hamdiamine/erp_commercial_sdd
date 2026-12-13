# AGENTS.md — Constitution & Routeur SDD

Ce document est la constitution et le point d'entrée principal du dépôt pour le **Spec-Driven Development (SDD)**. Tout agent IA ou développeur intervenant sur ce projet doit le lire et s'y conformer strictement.

---

## 1. Contexte & Feuille de route (4 phases)

Application de **gestion commerciale multi-sociétés (multi-tenant)** conçue pour les **PME tunisiennes**, hébergée sur un **VPS unique**.

| Phase | Périmètre fonctionnel |
| :--- | :--- |
| **V1 (MVP)** | Socle multi-tenant, RBAC, référentiels, cycle de vente (`Devis → BL → Facture → Avoir`), fiscalité tunisienne (TVA, FODEC, Timbre, suspension TVA), PDF légaux, règlements de base. |
| **V2** | Achats, Stock Ledger immuable (CUMP), portefeuille Chèques/Traites, Retenue à la Source & export TEJ. |
| **V3** | Pilotage/BI, export comptable, multi-devises, conformité El Fatoora (TEIF). |
| **V4** | E-commerce multi-boutiques SSR connecté à l'ERP (stock réservé, COD, paiements tunisiens). |

---

## 2. Stack Technique & Architecture Monorepo (`pnpm workspaces`)

- **Gestionnaire de paquets :** `pnpm` exclusivement (jamais `npm` ni `yarn`).
- **Langage :** TypeScript (`strict: true`) partout (Front, Back, Packages partagés).
- **Backend — Architecture Microservices (Node.js, TypeScript, Prisma ORM, PostgreSQL) :**
  - `apps/api-gateway` : Point d'entrée unique, routage, rate-limiting, validation JWT et injection du contexte (`tenant_id`, `user_id`, `correlation_id`).
  - `apps/auth-service` : Authentification, gestion des tenants, utilisateurs, profils et droits (RBAC).
  - `apps/commercial-service` : Core Commercial (référentiels, ventes, fiscalité TN, achats, stock, trésorerie).
  - `apps/audit-service` : Audit et mouchard (consommation asynchrone des événements métier et sécurité).
- **Communication inter-services :**
  - **Synchrone :** REST / HTTP interne via l'API Gateway.
  - **Asynchrone :** **Apache Kafka** (mode KRaft sur le VPS unique) pour le découplage et l'audit.
- **Frontend ERP (Back-Office — `apps/erp-web`) :** React 19, TypeScript, TanStack React Query, Tailwind CSS, shadcn/ui.
- **Frontend E-Commerce (V4 — SSR / SEO — `apps/storefront`) :** Next.js (App Router / SSR), React, TypeScript, Tailwind CSS, shadcn/ui.
- **Packages partagés (`packages/`) :**
  - `@repo/fiscal-tn` : moteur de calcul fiscal tunisien pur (millimes, remises, FODEC, TVA, suspension TVA, Timbre fiscal, avoirs — zéro dépendance runtime, utilisable côté backend et frontend, ré-exportable par `@repo/domain`).
  - `@repo/domain` : types partagés et règles métier transverses (peut ré-exporter `@repo/fiscal-tn`).
  - `@repo/ui` : composants shadcn/ui partagés.
  - `@repo/events` : schémas et contrats des événements Kafka.
- **Infrastructure :** VPS unique, Docker, Nginx, PostgreSQL, Apache Kafka (KRaft), Redis (cache/verrous à partir de V4).

---

## 3. Workflow SDD Obligatoire

Toute tâche d'implémentation doit suivre cet ordre sans exception :

1. **Lire les règles :** Consulter `.agent/rules/` avant toute action.
2. **Lire les spécifications :** Lire `spec.md`, `acceptance.md` ainsi que les règles concernées dans `specs/02-domain-rules/` pour la fonctionnalité ciblée.
3. **Planifier et faire valider :** Proposer un plan d'implémentation clair et attendre la validation avant d'écrire du code.
4. **Tester selon les contrats :** Écrire les tests à partir de `specs/04-contracts/` et des critères définis dans `acceptance.md`.
5. **Zéro règle inventée :** Ne jamais inventer ni supposer une règle métier ; en cas d'ambiguïté, mettre à jour la spécification **avant** de modifier le code.

---

## 4. Garde-fous Critiques (Inviolables)

- **Isolation Multi-Tenant :** `tenant_id` est obligatoire sur chaque entité métier. Aucune requête ne doit jamais traverser la frontière d'une société.
- **Précision Fiscale (Millimes) :** 3 décimales exactes (`Prisma.Decimal` ou entiers en millimes). Aucun `float` ni `number` binaire n'est toléré pour les montants financiers.
- **Immuabilité Légale :** Une facture validée n'est jamais modifiée ni supprimée. Toute correction s'effectue exclusivement via une **Facture d'Avoir**.
- **Séparation des Contrats :** L'API interne ERP (`openapi-erp-v1.yaml`) et l'API publique Storefront (`openapi-storefront-v4.yaml`) restent strictement séparées.
- **Database-per-Service :** Chaque microservice possède son propre schéma/client Prisma ; interdiction absolue d'accéder directement aux tables d'un autre microservice.
- **Enveloppe Kafka standardisée :** Tout événement publié sur Kafka doit inclure `event_id`, `event_type`, `timestamp`, `tenant_id`, `user_id` et `correlation_id`.
- **Audit découplé :** `audit-service` consomme les événements Kafka de manière asynchrone ; il n'est jamais appelé en synchrone par le `commercial-service`.

---

## 5. Carte des Spécifications

| Emplacement | Rôle |
| :--- | :--- |
| `.agent/rules/` | Garde-fous techniques et workflow des agents. |
| `specs/00-constitution/` | Vision produit et glossaire métier/fiscal tunisien. |
| `specs/01-architecture/` | Isolation multi-tenant, modèle de données, séquences, routage Nginx. |
| `specs/02-domain-rules/` | Moteur fiscal TN, suspension TVA, immuabilité, montant en lettres, stock web. |
| `specs/03-features/` | Spécifications fonctionnelles par phase (`phase-1-mvp` à `phase-4-ecommerce`). |
| `specs/04-contracts/` | Contrats OpenAPI, webhooks de paiement, vecteurs de test JSON et `specs/04-contracts/kafka-events.yaml` (contrats des topics et schémas d'événements asynchrones). |

---

## 6. Commandes du Projet (`pnpm`)

```bash
# Installation des dépendances
pnpm install

# Développement (monorepo complet / Back-Office ERP uniquement)
pnpm dev
pnpm --filter @repo/erp-web dev

# Base de données (Prisma — par microservice : auth-service, commercial-service, audit-service)
pnpm --filter @repo/<service> prisma migrate dev
pnpm --filter @repo/<service> prisma generate

# Qualité & Tests
pnpm test
pnpm lint && pnpm typecheck
```
