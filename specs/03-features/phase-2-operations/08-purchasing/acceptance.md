# Critères d'Acceptation — 08 : Fournisseurs & Chaîne Achats Locaux (`08-purchasing`)

- **Spécification associée :** [spec.md](./spec.md)
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml)
- **Convention de test :** Chaque scénario ci-dessous constitue un contrat vérifiable par tests unitaires, tests d'intégration API (`commercial-service` / `api-gateway`), non-régression fiscale (`@repo/fiscal-tn`), isolation multi-tenant et UI (`apps/erp-web`).

---

## 1. Référentiel Fournisseurs (`ref_fournisseur`)

### AC-ACH-01 : CRUD Fournisseur, normalisation code & contrôle MF conditionnel
- **Given** un utilisateur du `Tenant A` disposant de `suppliers:manage`
- **When** il crée un fournisseur local (`code: "frn-01"`, `categorie_fournisseur: "LOCAL"`, `matricule_fiscal: "1456789/B/M/000"`, `regime_tva: "ASSUJETTI"`)
- **Then** le fournisseur est créé (`201 Created`) avec `code = "FRN-01"`, `devise_defaut = "TND"`, `statut = "ACTIF"`.
- **When** il tente de créer un second fournisseur `"FRN-01"` dans le même tenant
- **Then** la requête retourne **`409 Conflict` (`ERR-FRN-DUPLICATE-CODE`)**.
- **When** il tente de créer un fournisseur `LOCAL` sans `matricule_fiscal`
- **Then** la requête retourne **`400 Bad Request` (`ERR-FRN-TAX-ID-REQUIRED`)**.
- **When** il crée un fournisseur `ETRANGER` sans `matricule_fiscal`
- **Then** la création réussit (`201 Created`).

---

## 2. Chaîne Achats Complète (`BC → BR partiel → Facture consolidée`)

### AC-ACH-02 : BC → Réceptions partielles → Facture consolidée multi-BR & zéro double entrée stock
- **Given** un fournisseur `FRN-01` (`ASSUJETTI`), un dépôt par défaut `DEP-PRINCIPAL`, et un article `ART-1` (`mode_gestion_stock = QUANTITE`, `qte_physique = "0.000"`, `cump_tnd = "0.000"`)
- **When** :
  1. Un BC `BCF-2026-00001` est créé et validé pour `10.000` unités de `ART-1` à `"100.000"` TND HT (TVA 19 %).
  2. Un 1er BR `BR-1` lié au BC est validé pour `6.000` unités sur `DEP-PRINCIPAL`.
  3. Un 2e BR `BR-2` lié au BC est validé pour `4.000` unités sur `DEP-PRINCIPAL`.
  4. Une Facture Fournisseur `FA-1` (`numero_facture_fournisseur: "FF-2026-889"`, `timbre_fiscal_applique: true`) consolidant `BR-1` et `BR-2` (total `10.000` unités) est créée et validée.
- **Then** :
  - Après `BR-1` : `BCF.statut = RECUE_PARTIELLEMENT`, `bc_ligne.qte_recue = "6.000"`, `ART-1.qte_physique = "6.000"`, `cump_tnd = "100.000"`, 1 mouvement `ENTREE_ACHAT` de `6.000`.
  - Après `BR-2` : `BCF.statut = RECUE`, `bc_ligne.qte_recue = "10.000"`, `ART-1.qte_physique = "10.000"`, 2e mouvement `ENTREE_ACHAT` de `4.000`.
  - Après validation `FA-1` :
    - `numero_interne = "FA-2026-00001"`, `statut = VALIDEE`, `BR-1.statut = FACTURE`, `BR-2.statut = FACTURE` ;
    - `montant_ht = "1000.000"`, `montant_tva = "190.000"`, `timbre_fiscal = "1.000"`, `net_a_payer_ttc = "1191.000"` ;
    - **aucun mouvement stock supplémentaire** n'est généré (`ART-1.qte_physique` reste `"10.000"` — zéro double entrée) ;
    - `documents_lies` sur `FA-1` expose `FRN-01` (`SUPPLIER`), `BCF-2026-00001` (`PURCHASE_ORDER`), `BR-1` et `BR-2` (`GOODS_RECEIPT`).

### AC-ACH-03 : Rejet d'une réception dépassant le reliquat commandé
- **Given** un BC validé avec `qte_commandee = "10.000"` et `qte_recue = "6.000"`
- **When** un utilisateur tente de valider un BR de `"5.000"` unités sur cette ligne
- **Then** la requête est rejetée avec **`400 Bad Request` (`ERR-ACH-RECEIPT-EXCEEDS-PO`)**.

---

## 3. Flux Souples : BR Direct & Facture Fournisseur Directe

### AC-ACH-04 : BR direct (sans BC préalable)
- **Given** un fournisseur `FRN-01` et un article stocké `ART-2` (`qte_physique = "0.000"`)
- **When** un utilisateur crée et valide un BR sans `commande_id` (`commande_id: null`, `depot_id: DEP-PRINCIPAL`, `5.000` unités à `"40.000"` TND HT)
- **Then** le BR passe à `VALIDE` avec numéro séquentiel `BR-2026-XXXXX`, un mouvement `ENTREE_ACHAT` de `5.000` à `"40.000"` est généré et `ART-2.qte_physique = "5.000"`, `cump_tnd = "40.000"`.

### AC-ACH-05 : Facture Fournisseur directe (prestation non stockée vs article stocké)
- **Given** un article service `SRV-MAINT` (`mode_gestion_stock = NON_STOCKE`) et un article matériel `ART-COMP` (`mode_gestion_stock = QUANTITE`, `qte_physique = "0.000"`)
- **When** une Facture Fournisseur directe (sans BC ni BR, `depot_id = DEP-PRINCIPAL`) est validée avec 1 ligne `SRV-MAINT` (`1.000` à `"250.000"` HT) et 1 ligne `ART-COMP` (`3.000` à `"50.000"` HT)
- **Then** :
  - aucun mouvement stock n'est créé pour `SRV-MAINT` ;
  - un mouvement `ENTREE_ACHAT` de `3.000` à `"50.000"` est créé pour `ART-COMP` (`source_doc_type = SUPPLIER_INVOICE`), `ART-COMP.qte_physique = "3.000"`, `cump_tnd = "50.000"`, `stock_mouvement_genere = true`.

---

## 4. Unicité `numero_facture_fournisseur`, Suspension TVA & Immuabilité

### AC-ACH-06 : Unicité stricte de `numero_facture_fournisseur` par `(tenant_id, fournisseur_id)`
- **Given** une facture validée ou brouillon du fournisseur `FRN-01` portant `numero_facture_fournisseur = "FF-2026-889"`
- **When** un utilisateur tente de créer une seconde facture pour `FRN-01` avec `numero_facture_fournisseur = " ff-2026-889 "`
- **Then** la requête est rejetée avec **`409 Conflict` (`ERR-ACH-DUPLICATE-SUPPLIER-INVOICE`)**.
- **When** un utilisateur crée une facture pour un **autre** fournisseur `FRN-02` avec `"FF-2026-889"`
- **Then** la création réussit (`201 Created`).

### AC-ACH-07 : Achat en Suspension de TVA (taux 0 % & champs conditionnels)
- **Given** un fournisseur `FRN-SUSP` (`regime_tva = SUSPENSION`)
- **When** on tente de valider une facture avec `vat_suspension_applied = true` sans `vat_suspension_cert_number` ni `vat_suspension_po_ref`
- **Then** la requête est rejetée avec **`400 Bad Request` (`ERR-ACH-VAT-SUSPENSION-REFS-REQUIRED`)**.
- **When** les références sont fournies (`vat_suspension_cert_number: "ATT-2026-12"`, `vat_suspension_po_ref: "BCV-2026-09"`) et `timbre_fiscal_applique = false` sur une ligne de `"500.000"` HT (TVA théorique 19 %)
- **Then** `taux_tva_effectif = "0.00"`, `montant_tva = "0.000"`, `total_tva_suspendue = "95.000"`, `timbre_fiscal = "0.000"`, `net_a_payer_ttc = "500.000"`.

### AC-ACH-08 : Immuabilité d'une Facture Fournisseur validée
- **Given** une Facture Fournisseur `FA-1` au statut `VALIDEE`
- **When** un client API envoie `PATCH /api/purchasing/invoices/{FA-1}` ou `POST /api/purchasing/invoices/{FA-1}/cancel`
- **Then** la requête est rejetée avec **`409 Conflict` (`ERR-ACH-INVOICE-IMMUTABLE`)**.

---

## 5. Avoir Fournisseur (`ach_avoir`) avec / sans `retour_stock`

### AC-ACH-09 : Avoir Fournisseur financier vs Avoir Fournisseur avec retour matériel
- **Given** `ART-1` avec `qte_physique = "10.000"`, `cump_tnd = "100.000"` dans `DEP-PRINCIPAL` et `STOCK_NEGATIF_AUTORISE = "BLOQUE"`
- **When** un Avoir Fournisseur `AVF-FIN` (`retour_stock = false`, remise `"50.000"` HT) est validé
- **Then** `AVF-FIN` passe à `VALIDEE` (`AVF-2026-00001`), `accounting_sign = -1`, et **aucun** mouvement de stock n'est créé (`qte_physique` reste `"10.000"`).
- **When** un Avoir Fournisseur `AVF-RET` (`retour_stock = true`, `depot_id = DEP-PRINCIPAL`, `3.000` unités de `ART-1`) est validé
- **Then** un mouvement `RETOUR_FOURNISSEUR` (`SORTIE`, `3.000`, `cout_unitaire_tnd = "100.000"`, `source_doc_type = SUPPLIER_CREDIT_NOTE`) est généré et `ART-1.qte_physique` passe à `"7.000"`.
- **When** un Avoir Fournisseur avec `retour_stock = true` tente de retourner `"12.000"` unités (dépassement stock physique avec politique `BLOQUE`)
- **Then** la validation est rejetée avec **`409 Conflict` (`ERR-STK-INSUFFICIENT-STOCK`)**.

---

## 6. Isolation Multi-Tenant & Sécurité RBAC

### AC-ACH-10 : Isolation cross-tenant stricte sur Fournisseurs et Documents Achats
- **Given** un fournisseur `FRN-B`, un BC `BCF-B`, un BR `BR-B` et une facture `FA-B` appartenant au `Tenant B`
- **When** un utilisateur authentifié du `Tenant A` tente de lire, modifier, valider ou référencer ces entités
- **Then** chaque requête retourne **`404 Not Found`** sans aucune fuite de données.
- **When** un utilisateur du `Tenant A` sans `goods_receipt:validate` tente `POST /api/purchasing/receipts/:id/validate`
- **Then** la requête retourne **`403 Forbidden`**.
