# ERP Commercial Multi-Tenant & E-Commerce (Tunisie)

Solution de gestion commerciale **multi-sociétés (SaaS / Multi-tenant)** conçue pour les PME tunisiennes et déployable sur un **VPS unique**, avec un module e-commerce SSR connecté nativement à l'ERP.

Ce projet est développé selon une approche stricte de **Spec-Driven Development (SDD)** : aucune fonctionnalité n'est codée sans spécification validée, règles métier formalisées et critères d'acceptation.

---

## Feuille de route (Phases)

- **V1 (MVP) — Socle & Facturation Légale :** Multi-tenant, RBAC, référentiels (Clients, Articles, Taxes TN), cycle de vente (Devis → BL → Facture → Avoir), moteur fiscal tunisien (TVA, FODEC, Timbre, suspension TVA), PDF légaux et règlements de base.
- **V2 — Maîtrise Opérationnelle :** Cycle d'achat, gestion de stock immuable (*Stock Ledger* & CUMP), portefeuille Chèques/Traites, Retenue à la Source (RS) et export **TEJ**.
- **V3 — Pilotage & Conformité :** Tableaux de bord, balance âgée, export comptable, multi-devises et préparation **El Fatoora (TEIF / TTN)**.
- **V4 — E-Commerce Connecté (SSR) :** Boutiques multi-tenants optimisées SEO, synchronisation catalogue/prix/stock réservé, paiement à la livraison (COD) et passerelles tunisiennes (ClicToPay, Konnect, Flouci, Paymee).

---

## Stack Technique

Le projet est organisé en **monorepo `pnpm workspaces`** entièrement typé en **TypeScript (`strict: true`)** :

| Couche | Technologies |
| :--- | :--- |
| **Gestionnaire de paquets** | `pnpm` |
| **Backend & API** | Node.js, TypeScript, Prisma ORM, PostgreSQL |
| **Frontend ERP (Back-Office)** | React 19, TypeScript, TanStack React Query, Tailwind CSS, shadcn/ui |
| **Frontend E-Commerce (V4)** | Next.js (App Router / SSR), React, TypeScript, Tailwind CSS, shadcn/ui |
| **Infrastructure** | VPS unique, Docker, Nginx, PostgreSQL, Redis (cache & verrous V4) |

---

## Structure du Dépôt

```text
.
├── AGENTS.md                 # Constitution du projet et workflow SDD pour les agents IA
├── GEMINI.md                 # Pointeur de contexte pour Antigravity / Gemini
├── .agent/                   # Garde-fous permanents et workflows d'exécution
├── specs/                    # Source de vérité fonctionnelle, technique et contrats API
│   ├── 00-constitution/      # Vision produit et glossaire métier tunisien
│   ├── 01-architecture/      # Isolation multi-tenant, modèle de données, séquences
│   ├── 02-domain-rules/      # Moteur fiscal TN, immuabilité, stock web
│   ├── 03-features/          # Spécifications et tests d'acceptation (V1 à V4)
│   └── 04-contracts/         # OpenAPI, webhooks paiement, vecteurs de test JSON
├── apps/
│   ├── api/                  # Backend Node.js / TypeScript
│   ├── erp-web/              # Back-office React 19 + TanStack Query
│   └── storefront/           # [V4] Site E-Commerce Next.js (SSR / SEO)
└── packages/
    ├── db/                   # Schéma Prisma, migrations et client PostgreSQL
    ├── domain/               # Moteur fiscal tunisien (millimes) et règles partagées
    └── ui/                   # Composants shadcn/ui + Tailwind partagés
