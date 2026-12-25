# Critères d'Acceptation — 07 : Gestion de Stock, CUMP & Couplage Ventes (`07-inventory-stock`)

- **Spécification associée :** [spec.md](./spec.md)
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml)
- **Convention de test :** Chaque scénario ci-dessous constitue un contrat vérifiable par tests unitaires (`src/lib/stock-cump.ts`), tests d'intégration API (`commercial-service` / `api-gateway`), tests d'isolation cross-tenant et tests UI (`apps/erp-web`).

---

## 1. Dépôts & Référentiel Stock

### AC-STK-01 : Dépôt Principal par défaut unique par tenant
- **Given** un `Tenant A` provisionné par le seed idempotent
- **Then** un dépôt `DEP-PRINCIPAL` (`est_defaut = true`, `type_depot = PRINCIPAL`, `statut = ACTIF`) existe déjà.
- **When** un utilisateur ayant `warehouse:manage` crée un second dépôt `DEP-SFAX` (`est_defaut = false`) puis appelle `PATCH /api/inventory/warehouses/{DEP-SFAX}/set-default`
- **Then** `DEP-SFAX.est_defaut` devient `true` et `DEP-PRINCIPAL.est_defaut` bascule atomiquement à `false` (un seul `est_defaut = true` par tenant).
- **When** l'utilisateur tente de désactiver (`statut = INACTIF`) `DEP-SFAX` alors qu'il est le dépôt par défaut
- **Then** la requête est rejetée avec **`409 Conflict` (`ERR-STK-CANNOT-DEACTIVATE-DEFAULT-WAREHOUSE`)**.

### AC-STK-02 : Extension additive Article (`mode_gestion_stock` & `politique_stock_negatif`)
- **Given** un article existant migré avant le Lot 1
- **Then** son `mode_gestion_stock` vaut `NON_STOCKE` et sa `politique_stock_negatif` vaut `HERITE_TENANT`, préservant 100 % des tests existants de `03-sales-flow`.
- **When** un utilisateur crée ou met à jour un article physique avec `mode_gestion_stock: "QUANTITE"`, `seuil_alerte_stock: "5.000"`, `stock_securite: "2.000"`
- **Then** les champs sont persistés et retournés par `GET /api/referentials/articles/:id`.

---

## 2. Surcharge `STOCK_NEGATIF_AUTORISE` (Tenant vs Article)

### AC-STK-03 : Tenant `BLOQUE` + Article `AUTORISE` (surcharge permissive)
- **Given** `Tenant A` avec `ref_parametre_general.STOCK_NEGATIF_AUTORISE = "BLOQUE"`
- **And** un article `ART-A` (`mode_gestion_stock = QUANTITE`, `politique_stock_negatif = AUTORISE`) ayant `qte_physique = "2.000"` et `cump_tnd = "10.000"` dans `DEP-PRINCIPAL`
- **And** un article `ART-B` (`mode_gestion_stock = QUANTITE`, `politique_stock_negatif = HERITE_TENANT`) ayant `qte_physique = "2.000"` dans `DEP-PRINCIPAL`
- **When** on valide un BL de `5.000` unités de `ART-A` sur `DEP-PRINCIPAL`
- **Then** la validation réussit (`200 OK`), `ART-A.qte_physique` passe à `"-3.000"`, un mouvement `SORTIE_VENTE` de `5.000` à `10.000 TND` est écrit sans erreur ni alerte.
- **When** on tente de valider un BL de `5.000` unités de `ART-B` sur `DEP-PRINCIPAL`
- **Then** la validation est rejetée atomiquement avec **`409 Conflict` (`ERR-STK-INSUFFICIENT-STOCK`)** et aucun mouvement `stk_mouvement` n'est créé.

### AC-STK-04 : Tenant `AUTORISE` + Article `BLOQUE` (surcharge restrictive) & Mode `ALERTE`
- **Given** `Tenant A` avec `STOCK_NEGATIF_AUTORISE = "AUTORISE"`
- **And** un article `ART-CRIT` (`mode_gestion_stock = QUANTITE`, `politique_stock_negatif = BLOQUE`) ayant `qte_physique = "1.000"` dans `DEP-PRINCIPAL`
- **And** un article `ART-WARN` (`mode_gestion_stock = QUANTITE`, `politique_stock_negatif = ALERTE`) ayant `qte_physique = "1.000"` dans `DEP-PRINCIPAL`
- **When** on tente de valider une sortie de `3.000` unités de `ART-CRIT`
- **Then** la requête est rejetée avec **`409 Conflict` (`ERR-STK-INSUFFICIENT-STOCK`)**.
- **When** on valide une sortie de `3.000` unités de `ART-WARN`
- **Then** la validation réussit (`200 OK`), `qte_physique` passe à `"-2.000"`, et la réponse inclut `warnings` contenant `WARN-STK-NEGATIVE-STOCK`.

---

## 3. Calcul Exact du CUMP au Millime, Sorties & Transferts

### AC-STK-05 : Calcul CUMP multi-réceptions + sortie vente + transfert inter-dépôts
- **Given** un article `ART-CUMP` (`mode_gestion_stock = QUANTITE`) avec stock initial `0.000` dans `DEP-1` et `DEP-2`
- **When** les opérations suivantes sont exécutées dans l'ordre :
  1. **Réception 1** sur `DEP-1` : `10.000` unités à `"12.500"` TND HT
  2. **Réception 2** sur `DEP-1` : `20.000` unités à `"14.000"` TND HT
  3. **Sortie Vente (BL)** sur `DEP-1` : `5.000` unités
  4. **Transfert validé** de `DEP-1` vers `DEP-2` : `10.000` unités
  5. **Réception 3** sur `DEP-2` : `10.000` unités à `"15.000"` TND HT
- **Then** les soldes et CUMP exacts (arrondi Half-Up au millime) sont :
  1. Après Réception 1 (`DEP-1`) : `qte_physique = "10.000"`, `cump_tnd = "12.500"`.
  2. Après Réception 2 (`DEP-1`) : `qte_physique = "30.000"`, `cump_tnd = (10*12.500 + 20*14.000)/30 = 405.000/30 = "13.500"`.
  3. Après Sortie Vente (`DEP-1`) : `qte_physique = "25.000"`, `cump_tnd = "13.500"` (inchangé), `SORTIE_VENTE` valorisée à `"13.500"` (`valeur_totale_tnd = "67.500"`).
  4. Après Transfert `DEP-1 → DEP-2` :
     - `DEP-1` : `qte_physique = "15.000"`, `cump_tnd = "13.500"` (`TRANSFERT_SORTIE` à `"13.500"`).
     - `DEP-2` : `qte_physique = "10.000"`, `cump_tnd = "13.500"` (`TRANSFERT_ENTREE` à `"13.500"`).
  5. Après Réception 3 (`DEP-2`) : `qte_physique = "20.000"`, `cump_tnd = (10*13.500 + 10*15.000)/20 = "14.250"`.
  - L'invariant `SUM(ENTREE) - SUM(SORTIE) === qte_physique` est vérifié sur `DEP-1` et `DEP-2`.

### AC-STK-06 : Recalcul CUMP après stock négatif (`max(0, Stock_avant)`)
- **Given** un article avec `qte_physique = "-2.000"` et `cump_tnd = "10.000"` dans `DEP-1`
- **When** une entrée achat de `5.000` unités à `"16.000"` TND HT est enregistrée
- **Then** `qte_physique` passe à `"3.000"` et `cump_tnd` passe à **`"16.000"`** (et non `(−2×10 + 5×16)/3`).

---

## 4. Inventaire Physique

### AC-STK-07 : Inventaire avec écarts positifs, négatifs et nuls
- **Given** `DEP-PRINCIPAL` contenant :
  - `ART-1` : `qte_physique = "10.000"`, `cump_tnd = "20.000"`
  - `ART-2` : `qte_physique = "8.000"`, `cump_tnd = "15.000"`
  - `ART-3` : `qte_physique = "5.000"`, `cump_tnd = "50.000"`
- **When** l'utilisateur crée un inventaire `COMPLET` sur `DEP-PRINCIPAL`, saisit `qte_comptee`: `ART-1 = "12.000"` (+2), `ART-2 = "5.000"` (-3), `ART-3 = "5.000"` (0), puis valide via `POST /api/inventory/inventories/:id/validate`
- **Then** :
  - le numéro séquentiel `INV-2026-00001` est attribué et le statut passe à `VALIDE` ;
  - exactement **2 mouvements** sont générés (aucun pour `ART-3` dont l'écart est nul) :
    - `ART-1` : `INVENTAIRE_PLUS`, `ENTREE`, `2.000`, `cout_unitaire_tnd = "20.000"`, `stock_apres = "12.000"` ;
    - `ART-2` : `INVENTAIRE_MOINS`, `SORTIE`, `3.000`, `cout_unitaire_tnd = "15.000"`, `stock_apres = "5.000"` ;
  - l'événement `commercial.stock.inventory.validated` est publié sur `commercial.events`.

### AC-STK-08 : Blocage d'un second inventaire concurrent sur le même dépôt
- **Given** un inventaire au statut `EN_COURS` sur `DEP-PRINCIPAL`
- **When** un utilisateur tente de créer un second inventaire sur `DEP-PRINCIPAL`
- **Then** la requête est rejetée avec **`409 Conflict` (`ERR-STK-INVENTORY-ALREADY-OPEN`)**.

---

## 5. Couplage Ventes ↔ Stock

### AC-STK-09 : Chaîne `Commande → BL → Facture` — Réservation et zéro double sortie
- **Given** `STOCK_RESERVATION_SUR_COMMANDE = true` et `ART-VNT` (`mode_gestion_stock = QUANTITE`, `qte_physique = "20.000"`, `qte_reservee = "0.000"`, `cump_tnd = "30.000"`) dans `DEP-PRINCIPAL`
- **When** une Commande Client `CMD-1` de `8.000` unités est créée (`depot_id = DEP-PRINCIPAL`)
- **Then** `qte_physique = "20.000"`, `qte_reservee = "8.000"`, `qte_disponible = "12.000"`.
- **When** un BL `BL-1` de `8.000` unités issu de `CMD-1` est validé
- **Then** `SORTIE_VENTE` de `8.000` est créé (`source_doc_type = DELIVERY_NOTE`), `qte_physique = "12.000"`, `qte_reservee = "0.000"`, `qte_disponible = "12.000"`, `BL-1.stock_mouvement_genere = true`.
- **When** une Facture `FAC-1` est générée depuis `BL-1` (`bl_ligne_id IS NOT NULL`) et validée
- **Then** **aucun** mouvement de stock supplémentaire n'est généré (`qte_physique` reste `"12.000"` — zéro double sortie).

### AC-STK-10 : Facture Client directe (sans BL) — Sortie de stock unique
- **Given** `ART-VNT` avec `qte_physique = "12.000"` dans `DEP-PRINCIPAL`
- **When** une Facture Client directe `FAC-DIR` (`bl_ligne_id = null`, `depot_id = DEP-PRINCIPAL`) de `4.000` unités est validée
- **Then** un mouvement `SORTIE_VENTE` de `4.000` (`source_doc_type = INVOICE`) est généré, `qte_physique` passe à `"8.000"`, et `FAC-DIR.stock_mouvement_genere = true`.

### AC-STK-11 : Avoir Client avec et sans `reintegrer_stock`
- **Given** une facture validée `FAC-DIR` de `4.000` unités de `ART-VNT` (`qte_physique = "8.000"`, `cump_tnd = "30.000"`)
- **When** un Avoir Client `AV-FIN` (remise financière, `reintegrer_stock = false`) est validé
- **Then** aucun mouvement de stock n'est créé (`qte_physique` reste `"8.000"`).
- **When** un Avoir Client `AV-RET` (`nature_avoir = QUANTITATIF`, `reintegrer_stock = true`, `depot_id = DEP-PRINCIPAL`, quantité `2.000`) est validé
- **Then** un mouvement `RETOUR_CLIENT` (`ENTREE`, `2.000`, `cout_unitaire_tnd = "30.000"`, `source_doc_type = CREDIT_NOTE`) est créé et `qte_physique` passe à `"10.000"`.

---

## 6. Isolation Multi-Tenant & Sécurité RBAC

### AC-STK-12 : Isolation cross-tenant stricte sur Dépôts, Stock, Transferts et Inventaires
- **Given** un dépôt `DEP-B`, un transfert `TRF-B` et un inventaire `INV-B` appartenant au `Tenant B`
- **When** un utilisateur authentifié du `Tenant A` tente d'y accéder (`GET`, `PATCH`, `POST /validate`) ou de référencer `DEP-B` dans un transfert/ajustement du `Tenant A`
- **Then** chaque requête retourne **`404 Not Found`** sans aucune fuite de données, et le stock du `Tenant B` reste intact.
- **When** un utilisateur du `Tenant A` sans `stock_transfer:validate` appelle `POST /api/inventory/transfers/:id/validate`
- **Then** la requête retourne **`403 Forbidden`**.
