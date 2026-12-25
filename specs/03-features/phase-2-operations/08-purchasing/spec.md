# Spécification Fonctionnelle & Technique — 08 : Fournisseurs & Chaîne Achats Locaux (`08-purchasing`)

- **Phase :** Phase 2 — Lot 1 (Cœur opérationnel Achats & Stock)
- **Services impactés :** `apps/api-gateway`, `apps/auth-service` (catalogue `Permission` modules `REFERENTIALS` & `PURCHASING`), `apps/commercial-service` (`commercial_db`), `apps/audit-service` (`audit_db`), `apps/erp-web`, `packages/fiscal-tn` (`@repo/fiscal-tn`), `packages/events` (`@repo/events`)
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml), [test-vectors-fiscal.json](../../../04-contracts/test-vectors-fiscal.json)
- **Références architecture & métier :** [multi-tenant-isolation.md](../../../01-architecture/multi-tenant-isolation.md), [tn-tax-engine.md](../../../02-domain-rules/tn-tax-engine.md), [02-referentials/spec.md](../../phase-1-mvp/02-referentials/spec.md), [07-inventory-stock/spec.md](../07-inventory-stock/spec.md)

---

## 1. Objectif & Architecture Modulaire Backend

Fournir le référentiel **Fournisseurs** (`ref_fournisseur`) et la **chaîne Achats locaux** complète (`BC Fournisseur → Bon de Réception → Facture Fournisseur → Avoir Fournisseur`), en autorisant les flux souples (**BR direct** et **Facture Fournisseur directe**), la fiscalité tunisienne des achats (TVA déductible, FODEC, suspension TVA, timbre fiscal paramétrable) et l'intégration transactionnelle avec le moteur de stock CUMP (`07-inventory-stock`).

Conformément à la règle [01-stack-conventions.md](../../../../.agent/rules/01-stack-conventions.md), `apps/commercial-service` implémente **5 nouveaux modules métier** dans `src/modules/<module>/`, chacun strictement découpé en **5 fichiers** (`<module>.schema.ts`, `<module>.route.ts`, `<module>.controller.ts`, `<module>.service.ts`, `<module>.repository.ts`) :

| # | Module (`apps/commercial-service/src/modules/`) | Tables `commercial_db` | Responsabilité principale |
| :-: | :--- | :--- | :--- |
| 1 | `suppliers` | `ref_fournisseur` | CRUD Master Data Fournisseurs (symétrique au CRUD Client), désactivation logique |
| 2 | `purchase-orders` | `ach_commande`, `ach_commande_ligne`, `com_sequence_document` | Bons de Commande Fournisseur (`BCF`), suivi `qte_commandee` / `qte_recue` / `qte_facturee`, PDF |
| 3 | `goods-receipts` | `ach_bon_reception`, `ach_bon_reception_ligne`, `com_sequence_document` | Bons de Réception (`BR`) depuis BC ou directs, réceptions partielles, génération `ENTREE_ACHAT` & CUMP |
| 4 | `supplier-invoices` | `ach_facture`, `ach_facture_ligne`, `ach_facture_br`, `com_sequence_document` | Factures Fournisseurs (`FA`) depuis 1..N BR, depuis BC ou directes, unicité `numero_facture_fournisseur`, immuabilité |
| 5 | `supplier-credit-notes` | `ach_avoir`, `ach_avoir_ligne`, `com_sequence_document` | Avoirs Fournisseurs (`AVF`) financiers ou avec `retour_stock` (`RETOUR_FOURNISSEUR`) |

---

## 2. Règles Transversales Inviolables

- **Isolation Multi-Tenant :** `tenant_id` (`UUID NOT NULL`) obligatoire en tête de chaque index et contrainte d'unicité. Toute référence croisée (`fournisseur_id`, `depot_id`, `article_id`, `tva_id`, `commande_id`, `bon_reception_id`, `facture_id`) est vérifiée sur le même `tenant_id` (`404 Not Found` sinon).
- **Précision Fiscale Tunisienne (`@repo/fiscal-tn`) :** Tous les montants TND sont en `Decimal(15, 3)` (millimes exacts) et calculés via `calculateDocumentTotals` de `@repo/fiscal-tn` (HT, Remise `PERCENT`/`FIXED`, FODEC, assiette TVA, TVA déductible, suspension TVA, timbre fiscal paramétrable, Net à payer TTC). Aucun `float` binaire.
- **Immuabilité Légale :** Une Facture Fournisseur ou un Avoir Fournisseur au statut `VALIDEE` est **strictement immuable** (aucune modification ni suppression). Toute correction passe par un Avoir Fournisseur.
- **Séquences continues sans trou (`com_sequence_document`) :**
  - `PURCHASE_ORDER` → `BCF-{YYYY}-{SEQ5}` (attribué dès création)
  - `GOODS_RECEIPT` → `BROUIL-BR-<shortUuid>` en brouillon, `BR-{YYYY}-{SEQ5}` à la validation
  - `SUPPLIER_INVOICE` → `BROUIL-FA-<shortUuid>` en brouillon, `FA-{YYYY}-{SEQ5}` à la validation
  - `SUPPLIER_CREDIT_NOTE` → `BROUIL-AVF-<shortUuid>` en brouillon, `AVF-{YYYY}-{SEQ5}` à la validation
- **Exercice fiscal `OPEN` :** La validation de tout BR, Facture Fournisseur ou Avoir Fournisseur vérifie que `date_document` appartient à un exercice fiscal `OPEN` du tenant (`400 Bad Request`, `ERR-SALES-FISCAL-YEAR-CLOSED`).
- **Concurrence optimiste :** `version_lock` vérifié sur tout `PATCH` (`409 Conflict`, `ERR-CONCURRENCY-CONFLICT`).

---

## 3. Référentiel Fournisseurs (`ref_fournisseur`) — CRUD Master Data

Symétrique au CRUD Client (`ref_client`), exposé sur `/api/referentials/suppliers` (UI : `/referentials/suppliers`, séparé de la future Fiche Fournisseur 360° prévue au Lot 2).

### Règles de Gestion (`RG-FRN`)
- **RG-FRN-01 :** `code` normalisé `trim().toUpperCase()`, unique par `(tenant_id, code)` (`409 Conflict`, `ERR-FRN-DUPLICATE-CODE`).
- **RG-FRN-02 :** `matricule_fiscal` obligatoire si `categorie_fournisseur IN ('LOCAL', 'ETAT')` ; optionnel si `ETRANGER` ou `AUTRE`.
- **RG-FRN-03 :** `regime_tva` ∈ `{ ASSUJETTI, NON_ASSUJETTI, SUSPENSION }`.
  - `NON_ASSUJETTI` : taux TVA effectif `0 %` par défaut sur les documents achats.
  - `SUSPENSION` : achats en suspension de TVA (`0 %`) avec références d'attestation / BC visé.
- **RG-FRN-04 :** `devise_defaut` vaut `"TND"` en Lot 1 (champ conservé pour compatibilité directe avec les dossiers d'importation multi-devises du Lot 2).
- **RG-FRN-05 :** Désactivation logique (`PATCH /api/referentials/suppliers/:id/status`) uniquement ; aucune suppression physique si référencé par un document achat.

---

## 4. Chaîne Achats Locaux (`ach_*`)

### 4.1 Parcours Souples Autorisés
1. **Cycle complet :** `BC Fournisseur → 1..N BR (partiels ou total) → Facture Fournisseur (regroupée multi-BR ou simple) → Avoir Fournisseur`.
2. **BR direct :** `BR direct (sans BC) → Facture Fournisseur`.
3. **Facture Fournisseur directe :** `Facture Fournisseur (sans BC ni BR)` — ex. frais généraux, prestations, abonnements, ou achats comptoir. Si une ligne concerne un article stocké (`mode_gestion_stock !== 'NON_STOCKE'`), la validation génère automatiquement `ENTREE_ACHAT` (zéro double entrée car `br_ligne_id IS NULL`).

### 4.2 Bon de Commande Fournisseur (`ach_commande`)
```mermaid
stateDiagram-v2
    [*] --> BROUILLON
    BROUILLON --> VALIDE : POST /validate (purchase_order:validate)
    VALIDE --> RECUE_PARTIELLEMENT : Validation BR partiel
    VALIDE --> RECUE : Validation BR complet
    RECUE_PARTIELLEMENT --> RECUE : Réception solde
    VALIDE --> SOLDEE : POST /close
    RECUE_PARTIELLEMENT --> SOLDEE : POST /close
    BROUILLON --> ANNULEE : POST /cancel
    VALIDE --> ANNULEE : POST /cancel (si qte_recue = 0)
```
- **RG-BCF-01 :** Aucun impact stock ni comptable à la validation du BC.
- **RG-BCF-02 :** Chaque ligne suit `qte_commandee`, `qte_recue` (`<= qte_commandee` sauf tolérance explicite non activée en Lot 1) et `qte_facturee`.
- **RG-BCF-03 :** Un BC ne peut être annulé que si `SUM(qte_recue) === 0` et aucune facture non annulée ne le référence (`409 Conflict`, `ERR-ACH-PO-HAS-RECEIPTS`). Sinon, utiliser `POST /close` (`SOLDEE`).

### 4.3 Bon de Réception (`ach_bon_reception`)
```mermaid
stateDiagram-v2
    [*] --> BROUILLON
    BROUILLON --> VALIDE : POST /validate (goods_receipt:validate)
    VALIDE --> FACTURE_PARTIELLEMENT : Facture partielle validée
    VALIDE --> FACTURE : Facture totale validée
    FACTURE_PARTIELLEMENT --> FACTURE : Facturation du solde
    BROUILLON --> ANNULE : POST /cancel
```
- **RG-BR-01 :** `depot_id` obligatoire (pré-rempli automatiquement avec le dépôt par défaut du tenant).
- **RG-BR-02 :** `reference_bl_fournisseur` (numéro du BL papier remis par le fournisseur) optionnel mais recommandé pour traçabilité.
- **RG-BR-03 (Réception partielle) :** Un BR lié à un BC vérifie pour chaque ligne liée que `br_ligne.qte_recue <= bc_ligne.qte_commandee - bc_ligne.qte_recue` (`400 Bad Request`, `ERR-ACH-RECEIPT-EXCEEDS-PO`).
- **RG-BR-04 (Impact Stock & CUMP) :** À `POST /api/purchasing/receipts/:id/validate` :
  - Attribue `BR-{YYYY}-{SEQ5}` et fige `fournisseur_snapshot_json`.
  - Met à jour `ach_commande_ligne.qte_recue` et le statut du BC parent (`RECUE_PARTIELLEMENT` / `RECUE`).
  - Pour chaque ligne dont `article.mode_gestion_stock !== 'NON_STOCKE'` :
    - Calcule le **prix unitaire net HT** de la ligne (`net_ht / qte_recue` arrondi Half-Up au millime — hors TVA déductible).
    - Génère atomiquement un mouvement `ENTREE_ACHAT` dans `stk_mouvement` sur `br.depot_id` et **recalcule le CUMP** selon `RG-STK-03`.
  - Passe `stock_mouvement_genere = true`, statut `VALIDE`, et publie `commercial.purchase.receipt.validated`.
- **RG-BR-05 :** Un BR `VALIDE` ne peut plus être annulé (correction via Avoir Fournisseur avec `retour_stock = true`, `AJUSTEMENT_SORTIE` ou contre-passation `ANNULATION_ENTREE`).

### 4.4 Facture Fournisseur (`ach_facture`)
```mermaid
stateDiagram-v2
    [*] --> BROUILLON
    BROUILLON --> VALIDEE : POST /validate (supplier_invoice:validate)
    BROUILLON --> ANNULEE : POST /cancel
    VALIDEE --> [*]
```
- **RG-FA-01 (Unicité anti-doublon) :** `numero_facture_fournisseur` est **obligatoire** (normalisé `trim().toUpperCase()`). La contrainte `UNIQUE (tenant_id, fournisseur_id, numero_facture_fournisseur)` (sur les factures non annulées via index unique partiel `WHERE statut != 'ANNULEE'`) garantit qu'une même facture fournisseur ne peut jamais être saisie deux fois (`409 Conflict`, `ERR-ACH-DUPLICATE-SUPPLIER-INVOICE`).
- **RG-FA-02 (Regroupement multi-BR & Partiel) :** Une facture fournisseur peut consolider `1..N` BR validés du **même `(tenant_id, fournisseur_id)`** via la table de jointure `ach_facture_br`. Chaque ligne liée vérifie `qte_facturee_new <= br_ligne.qte_recue - br_ligne.qte_facturee` (`400 Bad Request`, `ERR-ACH-INVOICE-EXCEEDS-RECEIPT`).
- **RG-FA-03 (Fiscalité Achats TN) :**
  - Calcul via `@repo/fiscal-tn` : Brut HT, Remise, Net HT, FODEC (si ligne `soumis_fodec = true`), Assiette TVA, TVA déductible (ventilation par taux), Timbre fiscal (`timbre_fiscal_applique` booléen paramétrable — défaut `true` à `1.000 TND`, désactivable pour factures exonérées de timbre ou fournisseurs étrangers/État), Net à payer TTC.
  - **Suspension TVA :** si `vat_suspension_applied = true` (pré-coché si `fournisseur.regime_tva = SUSPENSION`), les champs `vat_suspension_cert_number` et `vat_suspension_po_ref` deviennent **conditionnellement obligatoires** (`<Label required />` dynamique), le taux effectif TVA passe à `0 %` et `total_tva_suspendue` est calculé et persisté.
  - Calcul de `date_echeance` par défaut : `date_facture + fournisseur.delai_paiement_jours` (surchargeable en brouillon).
- **RG-FA-04 (Impact Stock Facture Directe — Zéro Double Entrée) :**
  - À la validation (`POST /api/purchasing/invoices/:id/validate`), le moteur stock ne traite **exclusivement** que les lignes vérifiant **`br_ligne_id IS NULL`** ET **`article_id IS NOT NULL`** ET **`article.mode_gestion_stock !== 'NON_STOCKE'`**.
  - Si au moins une ligne directe stockée est présente, `depot_id` est requis (pré-rempli avec le dépôt par défaut du tenant) et un mouvement `ENTREE_ACHAT` (avec recalcul CUMP au prix unitaire net HT) est généré atomiquement.
  - Les lignes issues d'un BR (`br_ligne_id IS NOT NULL`) sont **strictement ignorées** par le moteur stock (déjà entrées à la validation du BR).
- **RG-FA-05 (Immuabilité) :** Une fois `VALIDEE`, `ach_facture` est strictement immuable ; le numéro interne `FA-{YYYY}-{SEQ5}` et `fournisseur_snapshot_json` sont figés.

### 4.5 Avoir Fournisseur (`ach_avoir`)
```mermaid
stateDiagram-v2
    [*] --> BROUILLON
    BROUILLON --> VALIDEE : POST /validate (supplier_credit_note:validate)
    BROUILLON --> ANNULEE : POST /cancel
    VALIDEE --> [*]
```
- **RG-AVF-01 :** Porte un `numero_avoir_fournisseur` (numéro officiel émis par le fournisseur, unique par `(tenant_id, fournisseur_id, numero_avoir_fournisseur)` hors `ANNULEE`), un numéro interne `AVF-{YYYY}-{SEQ5}`, un lien optionnel `facture_origine_id` (`ach_facture` validée du même fournisseur), et un `motif` obligatoire.
- **RG-AVF-02 (Option `retour_stock`) :**
  - `retour_stock` (`Boolean`, défaut `false`).
  - Si `retour_stock === false` : avoir purement financier (remise commerciale, erreur de prix) — aucun mouvement stock.
  - Si `retour_stock === true` : `depot_id` devient **obligatoire** (`400 Bad Request`, `ERR-STK-WAREHOUSE-REQUIRED`). À la validation, pour chaque ligne d'article stocké (`mode_gestion_stock !== 'NON_STOCKE'`), génère un mouvement `RETOUR_FOURNISSEUR` (`SORTIE`) sur `depot_id` en appliquant **`RG-STK-01`** (politique effective de stock négatif) au CUMP courant.
- **RG-AVF-03 (Fiscalité & Signe) :** `accounting_sign = -1` ; `rembourser_timbre` booléen (défaut `false`). Calculs exacts via `@repo/fiscal-tn`.

---

## 5. Modèle de Données Prisma Additif (`apps/commercial-service`)

### 5.1 Nouvelles Énumérations & Extension Additive
- **Extension de `SalesDocumentType` :** ajouter `PURCHASE_ORDER`, `GOODS_RECEIPT`, `SUPPLIER_INVOICE`, `SUPPLIER_CREDIT_NOTE`.
- **Nouveaux Enums :**
  - `SupplierCategory` : `LOCAL`, `ETRANGER`, `ETAT`, `AUTRE`
  - `SupplierVatRegime` : `ASSUJETTI`, `NON_ASSUJETTI`, `SUSPENSION`
  - `PurchaseOrderStatus` : `BROUILLON`, `VALIDE`, `RECUE_PARTIELLEMENT`, `RECUE`, `SOLDEE`, `ANNULEE`
  - `GoodsReceiptStatus` : `BROUILLON`, `VALIDE`, `FACTURE_PARTIELLEMENT`, `FACTURE`, `ANNULE`
  - `SupplierInvoiceStatus` : `BROUILLON`, `VALIDEE`, `ANNULEE`
  - `SupplierCreditNoteStatus` : `BROUILLON`, `VALIDEE`, `ANNULEE`

### 5.2 Tables Référentiel & Achats

#### `Supplier` (`ref_fournisseur`)
| Champ | Type SQL / Prisma | Contraintes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé |
| `code` | `VARCHAR(30)` | `NOT NULL`, normalisé `UPPER`, `UNIQUE (tenant_id, code)` |
| `raison_sociale` | `VARCHAR(200)` | `NOT NULL` |
| `matricule_fiscal` | `VARCHAR(30)` | Nullable (requis si `LOCAL` \| `ETAT`) |
| `registre_rne` | `VARCHAR(40)` | Nullable |
| `categorie_fournisseur` | `SupplierCategory` | `NOT NULL`, défaut `LOCAL` |
| `regime_tva` | `SupplierVatRegime` | `NOT NULL`, défaut `ASSUJETTI` |
| `delai_paiement_jours` | `INT` | `NOT NULL`, défaut `30` |
| `devise_defaut` | `CHAR(3)` | `NOT NULL`, défaut `"TND"` |
| `modalite_paiement_id` | `UUID?` | Nullable, FK → `ref_modalite_paiement(id)` |
| `email` | `VARCHAR(150)` | Nullable |
| `telephone` | `VARCHAR(30)` | Nullable |
| `adresse` | `TEXT` | Nullable |
| `contacts_json` | `Json` | `@default("[]")` (liste structurée de contacts/adresses) |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` | Obligatoires |

#### `PurchaseOrder` (`ach_commande`) & `PurchaseOrderLine` (`ach_commande_ligne`)
- **`ach_commande` :** `id`, `tenant_id`, `numero_commande` (`UNIQUE (tenant_id, numero_commande)`), `exercice_comptable`, `fournisseur_id`, `depot_id?`, `date_commande` (`Date`), `date_livraison_prevue?` (`Date`), `reference_devis_fournisseur?`, `vat_suspension_applied`, `vat_suspension_cert_number?`, `vat_suspension_po_ref?`, `statut` (`PurchaseOrderStatus`), totaux millimes (`total_brut_ht`, `total_remise`, `total_net_ht`, `total_fodec`, `total_base_tva`, `total_tva`, `total_tva_suspendue`, `total_ttc`), `vat_breakdown_json`, `fournisseur_snapshot_json`, `notes?`, `validated_by?`, `validated_at?`, `motif_cloture_annul?`, audit + `version_lock`.
- **`ach_commande_ligne` :** `id`, `tenant_id`, `commande_id` (`Cascade`), `ordre`, `article_id?` (nullable pour ligne libre de service/frais), `code_article_snapshot`, `designation_snapshot_fr`, `designation_snapshot_ar?`, `unite_code_snapshot`, `qte_commandee`, `qte_recue` (`@default(0.000)`), `qte_facturee` (`@default(0.000)`), `prix_unitaire_ht`, `discount_type`, `taux_remise_pct`, `remise_fixe_tnd`, `soumis_fodec`, `tva_id`, `tva_code_snapshot`, `taux_tva_theorique`, `taux_tva_effectif`, montants ligne (`brut_ht`, `montant_remise`, `net_ht`, `montant_fodec`, `base_tva`, `montant_tva`, `montant_ttc`).

#### `GoodsReceipt` (`ach_bon_reception`) & `GoodsReceiptLine` (`ach_bon_reception_ligne`)
- **`ach_bon_reception` :** `id`, `tenant_id`, `numero_br` (`UNIQUE (tenant_id, numero_br)`), `has_legal_number`, `exercice_comptable`, `commande_id?` (nullable pour BR direct), `fournisseur_id`, `depot_id` (`NOT NULL`, FK → `stk_depot`), `date_reception` (`Date`), `reference_bl_fournisseur?`, `statut` (`GoodsReceiptStatus`), `stock_mouvement_genere` (`Boolean @default(false)`), totaux millimes, `vat_breakdown_json`, `fournisseur_snapshot_json`, `notes?`, `validated_by?`, `validated_at?`, audit + `version_lock`.
- **`ach_bon_reception_ligne` :** `id`, `tenant_id`, `bon_reception_id` (`Cascade`), `commande_ligne_id?`, `ordre`, `article_id?`, snapshots, `qte_recue`, `qte_facturee` (`@default(0.000)`), `prix_unitaire_ht`, `discount_type`, `taux_remise_pct`, `remise_fixe_tnd`, `soumis_fodec`, `tva_id`, `tva_code_snapshot`, `taux_tva_theorique`, `taux_tva_effectif`, montants ligne (`brut_ht`, `montant_remise`, `net_ht`, `montant_fodec`, `base_tva`, `montant_tva`, `montant_ttc`).

#### `SupplierInvoice` (`ach_facture`), `SupplierInvoiceLine` (`ach_facture_ligne`) & `SupplierInvoiceReceiptLink` (`ach_facture_br`)
- **`ach_facture` :** `id`, `tenant_id`, `numero_interne` (`UNIQUE (tenant_id, numero_interne)`), `has_legal_number`, `numero_facture_fournisseur` (`VARCHAR(60)`, index unique partiel `(tenant_id, fournisseur_id, numero_facture_fournisseur) WHERE statut != 'ANNULEE'`), `exercice_comptable`, `commande_id?`, `fournisseur_id`, `depot_id?` (requis si lignes directes stockées), `date_facture` (`Date`), `date_echeance` (`Date`), `statut` (`SupplierInvoiceStatus`), `stock_mouvement_genere` (`Boolean @default(false)`), `vat_suspension_applied`, `vat_suspension_cert_number?`, `vat_suspension_po_ref?`, `timbre_fiscal_applique` (`Boolean @default(true)`), `timbre_fiscal` (`Decimal(15,3)`), totaux millimes (`montant_brut_ht`, `total_remise`, `montant_ht`, `montant_fodec`, `total_base_tva`, `montant_tva`, `total_tva_suspendue`, `montant_ttc`, `net_a_payer_ttc`), `ventilation_tva_json`, `fournisseur_snapshot_json`, `notes?`, `validated_by?`, `validated_at?`, audit + `version_lock`.
- **`ach_facture_ligne` :** `id`, `tenant_id`, `facture_id` (`Cascade`), `commande_ligne_id?`, `br_ligne_id?`, `ordre`, `article_id?`, snapshots, `quantite`, `prix_unitaire_ht`, `discount_type`, `taux_remise_pct`, `remise_fixe_tnd`, `soumis_fodec`, `tva_id`, `tva_code_snapshot`, `taux_tva_theorique`, `taux_tva_effectif`, montants ligne.
- **`ach_facture_br` :** `id`, `tenant_id`, `facture_id` (`Cascade`), `bon_reception_id` (`Restrict`), `UNIQUE (tenant_id, facture_id, bon_reception_id)`.

#### `SupplierCreditNote` (`ach_avoir`) & `SupplierCreditNoteLine` (`ach_avoir_ligne`)
- **`ach_avoir` :** `id`, `tenant_id`, `numero_interne` (`UNIQUE (tenant_id, numero_interne)`), `has_legal_number`, `numero_avoir_fournisseur` (`VARCHAR(60)`, index unique partiel `(tenant_id, fournisseur_id, numero_avoir_fournisseur) WHERE statut != 'ANNULEE'`), `exercice_comptable`, `fournisseur_id`, `facture_origine_id?`, `date_avoir` (`Date`), `motif` (`TEXT NOT NULL`), `retour_stock` (`Boolean @default(false)`), `depot_id?`, `stock_mouvement_genere` (`Boolean @default(false)`), `rembourser_timbre` (`Boolean @default(false)`), `accounting_sign` (`Int @default(-1)`), `vat_suspension_applied`, `vat_suspension_cert_number?`, `vat_suspension_po_ref?`, totaux millimes (`montant_brut_ht`, `total_remise`, `montant_ht`, `montant_fodec`, `total_base_tva`, `montant_tva`, `total_tva_suspendue`, `timbre_fiscal`, `montant_ttc`), `ventilation_tva_json`, `fournisseur_snapshot_json`, `statut` (`SupplierCreditNoteStatus`), `validated_by?`, `validated_at?`, audit + `version_lock`.
- **`ach_avoir_ligne` :** `id`, `tenant_id`, `avoir_id` (`Cascade`), `facture_ligne_id?`, `ordre`, `article_id?`, snapshots, `quantite`, `prix_unitaire_ht`, `discount_type`, `taux_remise_pct`, `remise_fixe_tnd`, `soumis_fodec`, `tva_id`, `tva_code_snapshot`, `taux_tva_theorique`, `taux_tva_effectif`, montants ligne.

---

## 6. Matrice RBAC (`apps/auth-service`) & Navigation Croisée

### 6.1 Permissions Ajoutées
| Code (`ressource:action`) | Type | Module | Clé i18n | Rôle |
| :--- | :---: | :---: | :--- | :--- |
| `suppliers:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.suppliersManage` | CRUD Master Data Fournisseurs |
| `menu:purchasing` | `MENU` | `PURCHASING` | `permissions.purchasing.menuPurchasing` | Affichage du groupe menu « Achats » |
| `purchasing:read` | `ACTION` | `PURCHASING` | `permissions.purchasing.read` | Consultation BC, BR, Factures et Avoirs Fournisseurs |
| `purchase_order:create` | `ACTION` | `PURCHASING` | `permissions.purchasing.purchaseOrderCreate` | Création, édition, solde et annulation BC Fournisseur |
| `purchase_order:validate` | `ACTION` | `PURCHASING` | `permissions.purchasing.purchaseOrderValidate` | Validation BC Fournisseur |
| `goods_receipt:create` | `ACTION` | `PURCHASING` | `permissions.purchasing.goodsReceiptCreate` | Création, édition et annulation brouillon BR |
| `goods_receipt:validate` | `ACTION` | `PURCHASING` | `permissions.purchasing.goodsReceiptValidate` | Validation BR (génère `ENTREE_ACHAT` & CUMP) |
| `supplier_invoice:create` | `ACTION` | `PURCHASING` | `permissions.purchasing.supplierInvoiceCreate` | Création, édition et annulation brouillon Facture Fournisseur |
| `supplier_invoice:validate` | `ACTION` | `PURCHASING` | `permissions.purchasing.supplierInvoiceValidate` | Validation définitive Facture Fournisseur |
| `supplier_credit_note:create` | `ACTION` | `PURCHASING` | `permissions.purchasing.supplierCreditNoteCreate` | Création, édition et annulation brouillon Avoir Fournisseur |
| `supplier_credit_note:validate` | `ACTION` | `PURCHASING` | `permissions.purchasing.supplierCreditNoteValidate` | Validation définitive Avoir Fournisseur |

### 6.2 Navigation Croisée (`DocumentReferenceLink` & `LinkedDocumentsBar`)
- `SUPPLIER` → `/referentials/suppliers?selectedId=:id`
- `PURCHASE_ORDER` → `/purchasing/orders/:id`
- `GOODS_RECEIPT` → `/purchasing/receipts/:id`
- `SUPPLIER_INVOICE` → `/purchasing/invoices/:id`
- `SUPPLIER_CREDIT_NOTE` → `/purchasing/credit-notes/:id`

Chaque fiche détail (`BC`, `BR`, `Facture Fournisseur`, `Avoir Fournisseur`) retourne `documents_lies: { amont, aval, tresorerie, tiers }` rendu par `<LinkedDocumentsBar />` (ex. sur une Facture Fournisseur : `tiers` = Fournisseur, `amont` = BC + 1..N BR consolidés, `aval` = Avoirs Fournisseurs liés).

---

## 7. Spécifications UX / UI (`apps/erp-web`)

Conformité stricte à [06-ui-i18n-theming.md](../../../../.agent/rules/06-ui-i18n-theming.md) (i18n FR/AR, propriétés logiques RTL, `dir="ltr"` + `tabular-nums` sur montants TND, MF, numéros `BCF`/`BR`/`FA`/`AVF`, tokens sémantiques Light/Dark, `<Label required />` aligné 1:1 avec Zod, légende `* Champs obligatoires` / `* حقول إلزامية`).

- `/referentials/suppliers` : CRUD Fournisseurs (tiroir/formulaire avec `matricule_fiscal` conditionnellement requis si `LOCAL` | `ETAT`).
- `/purchasing/orders` & `/purchasing/orders/:id` : Liste & Workspace BC Fournisseur (bouton d'action rapide « Réceptionner » pour créer un BR pré-rempli avec le reliquat à recevoir).
- `/purchasing/receipts` & `/purchasing/receipts/:id` : Liste & Workspace BR (création directe ou depuis BC, dépôt par défaut pré-sélectionné, action rapide « Facturer »).
- `/purchasing/invoices` & `/purchasing/invoices/:id` : Liste & Workspace Facture Fournisseur (création directe ou consolidation multi-BR du même fournisseur, saisie obligatoire `numero_facture_fournisseur`, switch Timbre fiscal, champs conditionnels Suspension TVA, avertissement clair si la validation déclenche une entrée en stock directe).
- `/purchasing/credit-notes` & `/purchasing/credit-notes/:id` : Liste & Workspace Avoir Fournisseur (case `retour_stock` + sélecteur conditionnel `depot_id` avec `<Label required />` dynamique).

---

## 8. Hors Périmètre Explicite du Lot 1 (Réservé au Lot 2)

Les capacités suivantes sont explicitement **hors Lot 1** et planifiées pour le **Lot 2** :
- **Règlements Fournisseurs**, portefeuille d'effets à payer (chèques/traites émis) et **Retenue à la Source (RS) Fournisseur émise** (certificats RS & export TEJ).
- **Fiche Fournisseur 360°** (dashboard achats, balance âgée fournisseur, extrait de compte PDF).
- **Dossiers d'importation multi-devises** (devises étrangères, taux de change douane/banque) et ventilation des **frais d'approche (*Landed Cost*)** dans le CUMP.
- **Traçabilité unitaire par Numéro de Série (`SERIE`)** et gestion par **Lots/DLC (`LOT`)**.
