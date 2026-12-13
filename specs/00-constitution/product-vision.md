# Vision Produit & Feuille de Route

## 1. Objectif

Fournir un **ERP Commercial Multi-Tenant** conçu spécifiquement pour la réglementation fiscale et commerciale des **PME tunisiennes**, complété en phase 4 par une plateforme **E-Commerce SSR multi-boutiques** nativement connectée à l'ERP.

L'ensemble de la plateforme (microservices backend, PostgreSQL, Apache Kafka KRaft, Redis, Nginx, frontends) est dimensionné pour être hébergé et opéré sur un **VPS unique** via Docker Compose.

---

## 2. Feuille de Route (4 Phases)

| Phase | Périmètre fonctionnel | Livrables clés |
| :--- | :--- | :--- |
| **V1 — MVP** | Socle multi-tenant, authentification & RBAC, référentiels (Clients, Articles, Taxes TN), cycle de vente (`Devis → BL → Facture → Avoir`, facturation groupée de plusieurs BL), moteur fiscal tunisien (TVA, FODEC, Timbre fiscal, suspension de TVA), génération de PDF légaux, règlements de base (espèces, virement, chèque simple), journal d'audit asynchrone. | `api-gateway`, `auth-service`, `commercial-service`, `audit-service`, `erp-web`, `@repo/domain`, `@repo/events`, `@repo/ui`. |
| **V2 — Achats, Stock & Trésorerie** | Cycle d'achat (Fournisseurs, BC, BR, Factures d'achat), Stock Ledger immuable avec valorisation CUMP, portefeuille Chèques & Traites (échéancier, bordereaux, impayés), Retenue à la Source (RS) & génération d'export TEJ. | Extension de `commercial-service`, `@repo/domain` et `erp-web`. |
| **V3 — Pilotage, Comptabilité & El Fatoora** | Tableaux de bord BI & indicateurs de pilotage, export des écritures comptables, gestion multi-devises, préparation et génération du format XML **TEIF (El Fatoora / TTN)**. | Module reporting/export dans `commercial-service` et `erp-web`. |
| **V4 — E-Commerce Multi-Boutiques SSR** | Storefront public SSR/SEO (`apps/storefront` en Next.js) connecté à l'ERP par domaine (`Host`), gestion du stock réservé avec TTL, paiement à la livraison (COD) et intégration des passerelles tunisiennes (ClicToPay, Konnect, Flouci, Paymee). | `apps/storefront`, contrat `openapi-storefront-v4.yaml`, verrous Redis anti-overselling. |

---

## 3. Hors-Périmètre Explicite de la V1

Tout élément relevant de V2, V3 ou V4 est **strictement exclu** de l'implémentation V1. Ne jamais anticiper de tables, d'endpoints ou d'écrans pour :

- Module Achats et gestion des fournisseurs (V2).
- Stock Ledger, mouvements de stock, inventaires et calcul CUMP (V2).
- Portefeuille Chèques/Traites avancé, bordereaux de remise et suivi d'impayés (V2).
- Retenue à la Source (RS) et fichiers d'export TEJ (V2).
- BI avancée, export comptable, multi-devises et génération TEIF / El Fatoora (V3).
- Application `apps/storefront`, paniers web, stock réservé TTL, webhooks de paiement en ligne et COD (V4).

---

## 4. Personas Cibles

| Persona | Rôle métier | Périmètre d'accès |
| :--- | :--- | :--- |
| **Super-Admin Plateforme** | Opérateur SaaS gérant l'instance multi-tenant. | Provisionnement, suspension et supervision des sociétés (tenants) via `auth-service`. Aucun accès métier non autorisé aux écritures d'un tenant sans contexte dédié. |
| **Admin Société** | Dirigeant ou responsable informatique d'une PME cliente. | Configuration de la société (MF, RNE, logo, taxes, séquences), gestion des utilisateurs, profils et permissions RBAC au sein de son `tenant_id`. |
| **Commercial** | Gestionnaire des ventes et de la relation client. | Gestion du référentiel Clients/Articles, création et suivi des Devis, BL, Factures et Avoirs selon ses permissions RBAC. |
| **Financier / Comptable** | Responsable trésorerie et conformité fiscale. | Validation des factures, émission d'avoirs, saisie des règlements et lettrage, consultation des états fiscaux et journaux d'audit (RS/TEJ en V2, export comptable/TEIF en V3). |
| **Acheteur Web *(V4)*** | Client final passant commande sur la boutique d'une société. | Navigation catalogue SSR, panier, commande COD ou paiement en ligne sur `apps/storefront` uniquement (aucun accès au Back-Office ERP). |
