# Critères d'Acceptation — 03 : Flux Ventes (`03-sales-flow`)

- **Spécification de référence :** [spec.md](./spec.md)
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml), [test-vectors-fiscal.json](../../../04-contracts/test-vectors-fiscal.json)
- **Règles vérifiées :** Isolation multi-tenant (`02`), précision millimes & `@repo/fiscal-tn` (`03`), Kafka asynchrone (`04`), UI FR/AR + RTL + Dark/Light (`06`).

---

## 1. Cascade de Résolution Tarifaire & Fiscale (`POST /api/sales/pricing/resolve`)

### AC-PRICE-01 — Priorité Fiche Tarifs (`CLIENT` > `CATEGORIE_CLIENT` > `GLOBAL`) et Paliers de Quantité
- **Given** un article `ART-01`, un client `CL-01` appartenant à la catégorie `CAT-VIP`, et trois fiches tarifs `ACTIVE` couvrant `2026-06-15` :
  - `FT-GLOB` (`GLOBAL`) : palier `[1..100]` → `120.000 TND`, remise `0 %`
  - `FT-CAT` (`CATEGORIE_CLIENT = CAT-VIP`) : palier `[1..100]` → `110.000 TND`, remise `5 %`
  - `FT-CLI` (`CLIENT = CL-01`) : palier `[1..9]` → `105.000 TND` (`0 %`) et palier `[10..50]` → `95.000 TND` (`2.50 %`)
- **When** on appelle `POST /api/sales/pricing/resolve` pour `(CL-01, ART-01, date_document = "2026-06-15", quantite = "12.000")`
- **Then** le service répond `200 OK` avec `tarif_source = "FICHE_CLIENT"`, `prix_unitaire_ht = "95.000"`, `taux_remise_pct = "2.50"`, et `tarif_source_id = FT-CLI.id`.

### AC-PRICE-02 — Repli sur Tarification Historisée & Remontée d'Ancêtre via `ref_secteur_zone.path`
- **Given** aucune fiche tarif active ne couvre `ART-02`, et `ART-02` définit `type_entite_indexation_id = DIRECTION_REGIONALE`
- **And** l'arborescence `ref_secteur_zone` contient `DC-TUN` → `DR-SUD` (`type_entite = DIRECTION_REGIONALE`, `id = dr_sud_id`) → `GOV-SFAX` → `SEC-SFAX-1` (`path = "/<dc_id>/<dr_sud_id>/<gov_id>/<sec_id>/"`)
- **And** le client `CL-02` (catégorie `CAT-PME`) est rattaché à `SEC-SFAX-1`
- **And** `ref_tarification` possède deux fiches actives pour `ART-02` avec périodes valides au `2026-06-15` :
  - Tarif global `(ART-02, NULL, NULL)` : `200.000 TND`, TVA `19 %`
  - Tarif entité `(ART-02, dr_sud_id, NULL)` : `185.500 TND`, TVA `13 %` (période `2026-01-01`..`NULL`)
- **When** on appelle `POST /api/sales/pricing/resolve` pour `(CL-02, ART-02, date_document = "2026-06-15", quantite = "1")`
- **Then** le moteur remonte `ref_secteur_zone.path`, identifie l'ancêtre `DR-SUD` correspondant à `type_entite_indexation_id`, et retourne `tarif_source = "TARIF_ENTITE"`, `prix_unitaire_ht = "185.500"`, `taux_remise_pct = "0.00"`, `tva_code = "TVA-13"`, `taux_tva = "13.00"`.

### AC-PRICE-03 — Priorité Entité + Catégorie Client & Historisation Temporelle
- **Given** une tarification `(ART-02, dr_sud_id, CAT-PME)` ayant une période clôturée `2026-01-01..2026-05-31` à `170.000 TND` et une période ouverte `2026-06-01..NULL` à `175.000 TND`
- **When** on résout le tarif pour `date_document = "2026-05-20"` puis pour `date_document = "2026-06-15"`
- **Then** le service retourne respectivement `"170.000"` (`TARIF_ENTITE_CAT`) et `"175.000"` (`TARIF_ENTITE_CAT`).

### AC-PRICE-04 — Plafond de Remise & Éléments Liés (`elements_lies_ids`)
- **Given** `ART-01` rattaché à une sous-famille avec `remise_max_pct = 8.00` et ayant `elements_lies_ids = [ART-INST-01]`, et un client dont la catégorie autorise `remise_max_pct = 12.00`
- **When** on résout le tarif pour `(CL-01, ART-01)`
- **Then** la réponse inclut `remise_max_pct = "8.00"` (`MIN(8.00, 12.00)`) et `elements_lies` contenant la fiche et le prix résolu de `ART-INST-01`.

---

## 2. Moteur Fiscal Tunisien (`@repo/fiscal-tn`) & Précision Millimes

### AC-FISC-01 — FODEC Intégré dans l'Assiette TVA & Ventilation par Taux
- **Given** un client standard (`exonere_tva = false`, `fodec_exempt = false`, `stamp_duty_exempt = false`), `FODEC_RATE_BPS = 100` (1 %), `STAMP_DUTY_MILLIMES = 1000` (`1.000 TND`)
- **And** une facture contenant 1 ligne : `quantite = "2"`, `prix_unitaire_ht = "100.000"`, remise `10 %`, `soumis_fodec = true`, TVA `19 %`
- **When** le calcul est exécuté côté Front et côté Back via `@repo/fiscal-tn`
- **Then** :
  - `brut_ht = 200.000`, `remise = 20.000`, `net_ht = 180.000`
  - `fodec = 1.800`, `base_tva = 181.800` (`net_ht + fodec`)
  - `tva = 34.542` (`halfUp(181800 * 1900, 10000)`), `timbre = 1.000`
  - `total_ttc = 217.342` (strictement identique au millime près entre Front et Back).

### AC-FISC-02 — Suspension TVA Valide vs Attestation Expirée
- **Given** un client ayant `exonere_tva = true`, `vat_suspension_cert_number = "ATT-2026-009"`, `vat_suspension_po_ref = "BCV-44"`, `vat_suspension_valid_from = "2026-01-01"`, `vat_suspension_valid_until = "2026-06-30"`
- **When** on crée une facture datée du `"2026-06-15"`
- **Then** `vat_suspension_applied = true`, `total_tva = "0.000"`, `total_tva_suspendue > "0.000"`, et les mentions `ATT-2026-009` / `BCV-44` sont figées sur la facture
- **When** on crée une facture datée du `"2026-07-01"` (après expiration)
- **Then** `vat_suspension_applied = false`, la TVA théorique (`19 %`) est appliquée automatiquement et un avertissement explicite `EXPIRED` est remonté à l'utilisateur.

### AC-FISC-03 — Symétrie Facture / Avoir Total (`FULL`) vs Avoir Partiel (`PARTIAL`) & Timbre Fiscal
- **Given** une facture validée `FAC-2026-00001` d'un montant `total_ttc = 217.342 TND` incluant `timbre_fiscal_tnd = 1.000 TND`
- **When** on crée un avoir **Total (`FULL`)** reprenant à l'identique les lignes de la facture (sans surcharge de `refund_stamp_duty`)
- **Then** `refund_stamp_duty = true`, `timbre_fiscal_tnd = "1.000"`, `avoir.total_ttc = "217.342"`, `accounting_sign = -1` et `FAC.total_ttc - AVOIR.total_ttc === 0` au millime près
- **When** on crée un avoir **Partiel (`PARTIAL`)** sur 1 unité sans surcharge de `refund_stamp_duty`
- **Then** `refund_stamp_duty = false` et `timbre_fiscal_tnd = "0.000"`.

---

## 3. Cycle de Vie Devis Clients (`PROC-02` — `/api/sales/quotes`)

### AC-DEV-01 — Création, Alerte Encours Non Bloquante & Versioning `v1 → v2`
- **Given** un client actif avec `encours_autorise_tnd = 1000.000` et `encours_consomme_tnd = 800.000`
- **When** le commercial crée un devis de `500.000 TND TTC` (`duree_validite_jours = 30`, `date_devis = "2026-06-01"`)
- **Then** le devis est créé au statut `EN_COURS` avec `numero_devis = DEV-2026-00001`, `version_num = 1`, `date_expiration = "2026-07-01"`, `alerte_encours = true`, `depassement_encours_tnd = "300.000"` (non bloquant)
- **When** le devis est soumis (`EN_VALIDATION`) puis rejeté avec un motif `MOTIF_REJET` (`REJETE`)
- **Then** toute tentative de `PATCH` direct sur `v1` retourne `409 Conflict` (`ERR-DEV-NOT-EDITABLE`)
- **When** le commercial appelle `POST /api/sales/quotes/{id}/revise`
- **Then** une nouvelle version `version_num = 2` (`parent_devis_id = v1.id`) est créée au statut `EN_COURS` avec le même `numero_devis`.

### AC-DEV-02 — Validation & Génération Automatique de `ref_fiche_tarif`
- **Given** un devis `EN_VALIDATION` avec `convertir_fiche_tarif = true`
- **When** un valideur (`quote:validate`) appelle `POST /api/sales/quotes/{id}/validate`
- **Then** le devis passe à `VALIDE`, son `client_snapshot_json` est figé, une `ref_fiche_tarif` (`portee = CLIENT`, `client_id = devis.client_id`, `devis_origine_id = devis.id`, `statut = ACTIVE`, dates `[date_devis, date_expiration]`) est créée et liée via `fiche_tarif_generee_id`, et l'événement `commercial.quote.validated` est publié sur Kafka.

### AC-DEV-03 — Conversion 1 Devis → 3 Commandes Partielles avec Suivi des Reliquats (`CONVERTI_PARTIELLEMENT` → `CONVERTI`)
- **Given** un devis `DEV-2026-00010` au statut `VALIDE` (`date_expiration >= today`) pour le client `CL-01` contenant deux lignes :
  - `DL1` (`ART-01`, `quantite = "10.000"`, `qte_commandee = "0.000"`)
  - `DL2` (`ART-02`, `quantite = "6.000"`, `qte_commandee = "0.000"`)
- **When** on appelle `POST /api/sales/quotes/{id}/convert-to-order` avec `reference_bc_client = "BC-CLI-101"` et `lignes = [{ devis_ligne_id: DL1.id, quantite: "4.000" }]` (Commande 1)
- **Then** une commande `CMD-1` est créée (`devis_id = devis.id`, `reference_bc_client = "BC-CLI-101"`, `devis_ligne_id = DL1.id`), `DL1.qte_commandee` passe atomiquement à `"4.000"`, et le devis passe au statut **`CONVERTI_PARTIELLEMENT`**
- **When** on tente de convertir `"7.000"` sur `DL1` (reliquat restant = `6.000`)
- **Then** l'API rejette avec `400 Bad Request` (`ERR-CMD-EXCEEDS-QUOTE`)
- **When** on crée une Commande 2 (`reference_bc_client = "BC-CLI-102"`) pour `DL1 = "3.000"` et `DL2 = "6.000"`
- **Then** `CMD-2` est créée (`devis_id = devis.id` sans erreur d'unicité), `DL1.qte_commandee = "7.000"`, `DL2.qte_commandee = "6.000"`, et le devis reste **`CONVERTI_PARTIELLEMENT`**
- **When** on crée une Commande 3 (`reference_bc_client = "BC-CLI-103"`) pour le reliquat final `DL1 = "3.000"`
- **Then** `CMD-3` est créée, toutes les lignes atteignent `qte_commandee === quantite`, le devis bascule atomiquement à **`CONVERTI`**, et toute 4e tentative de conversion retourne `409 Conflict` (`ERR-DEV-ALREADY-CONVERTED`).

### AC-DEV-04 — Blocage Automatique d'un Devis Expiré & Déblocage Tracé (`sales.quotes.unlock_expired`)
- **Given** un devis `DEV-2026-00011` dont `date_expiration = "2026-05-01"` et `date_commande = "2026-05-15"` (`date_expiration < date_commande`, `expiration_debloquee = false`)
- **When** on tente `POST /api/sales/quotes/{id}/convert-to-order`
- **Then** l'API rejette automatiquement avec `409 Conflict` (`ERR-CMD-002`)
- **When** un utilisateur **sans** la permission `sales.quotes.unlock_expired` appelle `POST /api/sales/quotes/{id}/unlock-expired`
- **Then** `api-gateway` rejette avec `403 Forbidden`
- **When** un utilisateur habilité `sales.quotes.unlock_expired` appelle `POST /api/sales/quotes/{id}/unlock-expired` avec `motif_deblocage_expiration = "Court"` (< 10 caractères)
- **Then** l'API rejette avec `400 Bad Request`
- **When** cet utilisateur appelle `POST /api/sales/quotes/{id}/unlock-expired` avec `motif_deblocage_expiration = "Accord exceptionnel Direction Commerciale suite retard BC client"`
- **Then** le devis enregistre `expiration_debloquee = true`, `debloque_expiration_par = user.id`, `debloque_expiration_at`, `motif_deblocage_expiration`, publie `commercial.quote.expiration_unlocked` sur Kafka, et un nouvel appel à `POST /api/sales/quotes/{id}/convert-to-order` réussit (`201 Created`).

---

## 4. Cycle de Vie Commandes Clients (`PROC-03` — `/api/sales/orders`)

### AC-CMD-01 — Refus sur Client Bloqué en Recouvrement ou Contentieux
- **Given** un client au statut `BLOQUE_RECOUVREMENT` ou `CONTENTIEUX`
- **When** on appelle `POST /api/sales/orders` ou `POST /api/sales/quotes/{id}/convert-to-order` pour ce client
- **Then** l'API retourne `403 Forbidden` avec le code `ERR-CMD-001`.

### AC-CMD-02 — Blocage Automatique Encours & Déblocage Manuel Tracé
- **Given** un client actif avec `encours_autorise_tnd = 1000.000` et `encours_consomme_tnd = 600.000`
- **When** on crée une commande de `500.000 TND TTC`
- **Then** la commande est créée au statut **`BLOQUEE_ENCOURS`** (`est_bloquee_encours = true`, `depassement_encours_tnd = "100.000"`), l'événement `commercial.order.credit_blocked` est publié, et toute tentative de facturation depuis cette commande retourne `409 Conflict` (`ERR-CMD-CREDIT-BLOCKED`)
- **When** un utilisateur habilité `order:unblock_credit` appelle `POST /api/sales/orders/{id}/unblock-credit` avec `motif_deblocage = "Accord Direction Financière"`
- **Then** la commande passe à `EN_COURS`, `debloquee_par_user_id` et `debloquee_at` sont enregistrés, `ref_client.encours_consomme_tnd` est recalculé à `1100.000`, et `commercial.order.credit_unblocked` est publié.

### AC-CMD-03 — Détection Non Bloquante de Doublon d'Article sur Commande Ouverte
- **Given** une commande `CMD-2026-00001` au statut `EN_COURS` pour `CL-01` contenant `ART-01` (`qte_commandee = 5`, `qte_livree = 2`)
- **When** on crée une nouvelle commande `CMD-2026-00002` pour `CL-01` contenant également `ART-01`
- **Then** la commande est créée avec succès (non bloquée) et `commandes_doublons_json` contient la référence à `CMD-2026-00001` (`article_id = ART-01`, `qte_restante = "3.000"`).

### AC-CMD-04 — Solde Motivé & Annulation Hiérarchique Anti-Auto-Approbation
- **Given** une commande `EN_COURS` (`total_ttc = 400.000`)
- **When** l'utilisateur `U1` demande l'annulation (`POST /api/sales/orders/{id}/request-cancel` avec motif `MOTIF_SOLDE_CMD`)
- **Then** la commande passe à `EN_ANNULATION` (`annulation_demandee_par = U1`)
- **When** `U1` tente de valider sa propre demande (`POST /api/sales/orders/{id}/decide-cancel`)
- **Then** l'API rejette avec `403 Forbidden` (`ERR-CMD-SELF-APPROVE-FORBIDDEN`)
- **When** un supérieur `U2 !== U1` (`order:close_cancel`) valide l'annulation
- **Then** la commande passe à `ANNULEE` et `ref_client.encours_consomme_tnd` est décrémenté de `400.000`.

---

## 5. Cycle de Vie Bons de Livraison & PV de Réception (`com_bon_livraison` — `/api/sales/delivery-notes`)

### AC-BL-01 — Livraison Partielle puis Totale depuis Commande & Rejet Dépassement
- **Given** une commande `CMD-2026-00001` au statut `EN_COURS` pour `CL-01` contenant une ligne `L1` (`ART-MAT-01`, `qte_commandee = "10.000"`, `qte_livree = "0.000"`, `qte_soldee = "0.000"`)
- **When** un utilisateur (`delivery_note:create`) tente `POST /api/sales/delivery-notes/from-order/{cmd.id}` avec `qte_livree = "11.000"` sur `L1`
- **Then** l'API rejette avec `400 Bad Request` (`ERR-BL-EXCEEDS-ORDER`)
- **When** on crée un premier BL `BL1` (`type_document = BON_LIVRAISON`, `qte_livree = "4.000"` sur `L1`, `numero_serie_lot = "SN-2026-001..004"`) puis qu'on le valide (`POST /api/sales/delivery-notes/{BL1.id}/validate`)
- **Then** `BL1` reçoit le numéro séquentiel sans trou `BL-2026-00001`, passe au statut `VALIDE`, calcule ses totaux via `@repo/fiscal-tn` (`document_type = "DELIVERY_NOTE"`, sans timbre fiscal), `L1.qte_livree` passe atomiquement à `"4.000"`, `CMD-2026-00001.statut` passe à **`LIVREE_PARTIELLEMENT`**, et `commercial.delivery_note.validated` est publié
- **When** on crée et valide un second BL `BL2` pour le reliquat `qte_livree = "6.000"` sur `L1`
- **Then** `BL2` reçoit `BL-2026-00002`, `L1.qte_livree` atteint `"10.000"`, et `CMD-2026-00001.statut` passe automatiquement à **`LIVREE`**.

### AC-BL-02 — Consolidation Multi-BL (`BL1` + `BL2`) → 1 Facture & Rejets Clients Mixtes / Non Validés
- **Given** les deux BL validés `BL1` (`qte_livree = "4.000"`) et `BL2` (`qte_livree = "6.000"`) du client `CL-01`, ainsi qu'un BL brouillon `BL_DRAFT` de `CL-01` et un BL validé `BL_OTHER` d'un autre client `CL-02`
- **When** on tente `POST /api/sales/invoices/from-delivery-notes` avec `deliveryNoteIds = [BL1.id, BL_OTHER.id]`
- **Then** l'API rejette avec `400 Bad Request` (`ERR-FAC-BL-MIXED-CLIENTS`)
- **When** on tente `POST /api/sales/invoices/from-delivery-notes` avec `deliveryNoteIds = [BL1.id, BL_DRAFT.id]`
- **Then** l'API rejette avec `400 Bad Request` (`ERR-FAC-BL-NOT-VALIDATED`)
- **When** on appelle `POST /api/sales/invoices/from-delivery-notes` avec `deliveryNoteIds = [BL1.id, BL2.id]`
- **Then** un brouillon de facture `FAC_CONSO` est créé avec 2 liens dans `com_facture_bl` et les lignes reprenant `bl_ligne_id` et `commande_ligne_id` pour le reliquat facturable (`4.000` + `6.000`)
- **When** `FAC_CONSO` est validée (`POST /api/sales/invoices/{FAC_CONSO.id}/validate`)
- **Then** `BL1` et `BL2` passent tous deux au statut **`FACTURE`** (`qte_facturee = qte_livree`), `L1.qte_facturee` sur la commande passe à `"10.000"`, `ref_client.encours_consomme_tnd` est recalculé **sans aucun double comptage** entre Commande, BL et Facture, et `commercial.delivery_note.invoiced` + `commercial.invoice.validated` sont publiés.

### AC-BL-03 — BL Direct sans Commande, Blocage Client & Encours Sans Double Comptage
- **Given** un client `CL_BLK` au statut `BLOQUE_RECOUVREMENT` ou `CONTENTIEUX`
- **When** on tente `POST /api/sales/delivery-notes` (BL direct) pour `CL_BLK`
- **Then** l'API rejette avec `403 Forbidden` (`ERR-BL-CLIENT-BLOCKED`)
- **Given** un client actif `CL_ACT` avec `encours_consomme_tnd = "0.000"`
- **When** on crée un BL direct (`commande_id = null`) valorisé via `sales-pricing` pour un montant `montant_ttc = "250.000"` puis qu'on le valide
- **Then** `ref_client.encours_consomme_tnd` passe à `"250.000"`
- **When** on facture ce BL direct (`POST /api/sales/invoices/from-delivery-notes`) et qu'on valide la facture (ajoutant `1.000 TND` de timbre fiscal, soit `net_a_payer_ttc = "251.000"`)
- **Then** `ref_client.encours_consomme_tnd` passe exactement à `"251.000"` (et **jamais** `501.000` : zéro double comptage).

### AC-BL-04 — Mode `PV_RECEPTION` (Services), Zéro Friction & Paramètre `BL_OBLIGATOIRE_POUR_BIENS`
- **Given** un tenant avec les paramètres par défaut (`BL_OBLIGATOIRE_POUR_BIENS = false`, `BL_IMPRESSION_VALORISEE_DEFAUT = false`)
- **When** on crée une facture directe (`POST /api/sales/invoices`) ou depuis commande (`POST /api/sales/invoices/from-order/{id}` avec `mode = ORDER_REMAINING`) sans BL pour un service ou un bien
- **Then** la facturation réussit sans friction (`201 Created`)
- **When** on crée et valide un `PV_RECEPTION` (`type_document = PV_RECEPTION`) sans renseigner de champs transporteur/véhicule/chauffeur
- **Then** le document est validé avec succès et son PDF s'intitule *« Procès-Verbal de Réception »* (FR) / *« محضر استلام »* (AR) en masquant le bloc logistique
- **Given** le paramètre `BL_OBLIGATOIRE_POUR_BIENS` basculé à `true` pour ce tenant
- **When** on tente une facturation directe sans BL contenant un article de type **bien matériel**
- **Then** l'API rejette avec `400 Bad Request` (`ERR-FAC-BL-REQUIRED-FOR-GOODS`), tandis qu'une facturation directe contenant uniquement des **prestations de services** reste autorisée (`201 Created`).

### AC-BL-05 — Annulation BL Validé Non Facturé vs Refus si Facture Rattachée
- **Given** un BL validé `BL_OK` issu d'une commande `CMD-01` (`qte_livree = "4.000"` sur `L1`, `qte_facturee = "0.000"`, aucune facture liée dans `com_facture_bl`)
- **When** on tente `POST /api/sales/delivery-notes/{BL_OK.id}/cancel` avec `motif_annulation = "Erreur"` (< 10 caractères)
- **Then** l'API rejette avec `400 Bad Request`
- **When** un utilisateur (`delivery_note:cancel`) appelle `POST /api/sales/delivery-notes/{BL_OK.id}/cancel` avec `motif_annulation = "Retour marchandise avant départ camion"`
- **Then** `BL_OK.statut` passe à **`ANNULE`**, `CMD-01` voit `L1.qte_livree` restauré à `"0.000"` et son statut recalculé à `EN_COURS`, et `commercial.delivery_note.cancelled` est publié
- **Given** un BL validé `BL_LINKED` déjà rattaché à une facture (même au statut brouillon `EN_COURS`) via `com_facture_bl`
- **When** on tente `POST /api/sales/delivery-notes/{BL_LINKED.id}/cancel`
- **Then** l'API rejette avec `409 Conflict` (`ERR-BL-ALREADY-INVOICED`).

### AC-BL-06 — Garde-fou Anti-Double Facturation (Commande ↔ BL ↔ Facture)
- **Given** une commande `CMD-02` contenant une ligne `L1` (`qte_commandee = "10.000"`, `qte_facturee = "0.000"`, `qte_soldee = "0.000"`) sur laquelle un BL validé `BL1` a déjà livré `"6.000"` unités non encore facturées
- **When** un utilisateur tente de facturer directement depuis la commande (`POST /api/sales/invoices/from-order/{CMD-02.id}` avec `mode = ORDER_REMAINING`) pour une quantité `"7.000"` (supérieure au reliquat hors BL de `10 - 6 = 4.000`)
- **Then** l'API rejette avec `409 Conflict` (`ERR-CMD-OVER-INVOICING-WITH-BL`) afin d'empêcher toute double facturation entre la Commande et `BL1`
- **When** l'utilisateur facture directement `"4.000"` depuis la commande (reliquat non couvert par BL) et facture `"6.000"` depuis `BL1`
- **Then** les deux factures sont acceptées et le cumul facturé sur `L1` atteint exactement `"10.000"` (`<= qte_commandee`).

### AC-BL-07 — PDF BL Non Valorisé vs Valorisé & Mentions BL sur PDF Facture Consolidée
- **Given** un BL validé `BL-2026-00001` (`type_document = BON_LIVRAISON`, `imprimer_valorise = false`, contenant `numero_serie_lot = "LOT-99"`)
- **When** on appelle `GET /api/sales/delivery-notes/{id}/pdf?lang=fr` (sans paramètre `valued`) ou `?valued=false`
- **Then** le PDF retourné (`application/pdf`, taille > 0) contient MF société/client, adresse livraison, transporteur/véhicule/chauffeur, quantités, `LOT-99` et double cadre signature/cachet, **sans aucun prix unitaire ni total monétaire**
- **When** on appelle `GET /api/sales/delivery-notes/{id}/pdf?lang=fr&valued=true`
- **Then** le PDF inclut les prix unitaires HT, remises, ventilation TVA, FODEC et Total TTC (sans timbre fiscal)
- **And** sur `GET /api/sales/invoices/{FAC_CONSO.id}/pdf`, l'en-tête de la facture affiche automatiquement la liste des N° de BL rattachés (`BL-2026-00001`, `BL-2026-00002`) et leurs dates de livraison.

### AC-BL-08 — Isolation Cross-Tenant & RBAC sur Bons de Livraison
- **Given** un `Tenant A` et un `Tenant B` authentifiés
- **When** un utilisateur du `Tenant A` tente de consulter, modifier, valider, annuler, télécharger le PDF d'un BL du `Tenant B`, ou d'inclure un `bon_livraison_id` du `Tenant B` dans `POST /api/sales/invoices/from-delivery-notes`
- **Then** l'API retourne systématiquement `404 Not Found` sans fuite d'existence
- **And** un utilisateur sans `delivery_note:validate` ou `delivery_note:cancel` reçoit `403 Forbidden` au niveau d'`api-gateway`.

### AC-BL-09 — BL Multi-Commandes (`N Commandes → 1 BL`) & Recalcul Atomique des Commandes Impactées
- **Given** deux commandes ouvertes du même client `CL-01` :
  - `CMD-1` (`reference_bc_client = "PO-2026-A"`, `statut = EN_COURS`, ligne `CL1` : `ART-01`, `qte_commandee = "10.000"`, `qte_livree = "0.000"`)
  - `CMD-2` (`reference_bc_client = "PO-2026-B"`, `statut = EN_COURS`, ligne `CL2` : `ART-02`, `qte_commandee = "5.000"`, `qte_livree = "0.000"`)
  - et une commande `CMD-OTHER` appartenant à un autre client `CL-02`
- **When** on tente de créer un BL pour `CL-01` en incluant une ligne issue de `CMD-OTHER`
- **Then** l'API rejette avec `400 Bad Request` (`ERR-BL-MIXED-CLIENTS`)
- **When** on crée un BL unique `BL_MULTI` (`POST /api/sales/delivery-notes`) regroupant `CL1` (`qte_livree = "6.000"`) et `CL2` (`qte_livree = "5.000"`) puis qu'on le valide (`POST /api/sales/delivery-notes/{BL_MULTI.id}/validate`)
- **Then** `BL_MULTI.commande_id` est `null` (BL multi-commandes), chaque ligne conserve son `commande_ligne_id` (`CL1` / `CL2`), et atomiquement :
  - `CL1.qte_livree` passe à `"6.000"` et `CMD-1.statut` passe à **`LIVREE_PARTIELLEMENT`** ;
  - `CL2.qte_livree` passe à `"5.000"` et `CMD-2.statut` passe à **`LIVREE`** ;
  - `GET /api/sales/delivery-notes/{BL_MULTI.id}/pdf` imprime visiblement les deux références BC client uniques **`PO-2026-A`** et **`PO-2026-B`**
- **When** on annule `BL_MULTI` (`POST /api/sales/delivery-notes/{BL_MULTI.id}/cancel` avec motif `>= 10` car.)
- **Then** `CL1.qte_livree` et `CL2.qte_livree` reviennent à `"0.000"`, et `CMD-1.statut` comme `CMD-2.statut` reviennent atomiquement à **`EN_COURS`**.

---

## 6. Cycle de Vie Factures Clients (`PROC-04` — `/api/sales/invoices`)

### AC-FAC-01 — Numérotation Continue Sans Trou & Réinitialisation par Exercice
- **Given** l'exercice fiscal `2026` au statut `OPEN`
- **When** on crée un brouillon `F1` puis un brouillon `F2`, qu'on valide `F2` puis qu'on abandonne `F1` et qu'on crée/valide `F3`
- **Then** `F2` obtient `FAC-2026-00001` et `F3` obtient `FAC-2026-00002` (zéro trou dans la séquence légale)
- **And** deux validations concurrentes exécutées simultanément obtiennent deux numéros consécutifs distincts sans collision ni doublon (`SELECT ... FOR UPDATE` sur `com_sequence_document`)
- **And** une facture datée dans un exercice fiscal `CLOSED` est rejetée avec `400 Bad Request` (`ERR-SALES-FISCAL-YEAR-CLOSED`).

### AC-FAC-02 — Verrouillage Prix Unitaire (`prix_verrouille_facture`)
- **Given** un article avec `prix_verrouille_facture = true` dont le tarif résolu est `150.000 TND`
- **When** un utilisateur tente de créer ou modifier un brouillon de facture avec `prix_unitaire_ht = "120.000"` pour cet article
- **Then** l'API rejette avec `400 Bad Request` (`ERR-FAC-PRICE-LOCKED`).

### AC-FAC-03 — Pénalité de Retard (Moteur AST) & Surcharge Tracée vs Verrouillée
- **Given** une commande associée à une `ref_formule_penalite` (`modifiable_facture = true`, `jours_franchise = 5`, `expression = "MIN(MONTANT_TTC * TAUX_FIXE / 100 * NB_JOURS_RETARD, MONTANT_TTC * PLAFOND_PCT / 100)"`)
- **When** on crée la facture avec `nb_jours_retard_penalite = 15` (soit `10` jours effectifs) et qu'on surcharge `penalite_appliquee_tnd` avec `penalite_motif_surcharge = "Remise commerciale validée"`
- **Then** `penalite_calculee_tnd` conserve la valeur exacte évaluée par l'AST, `penalite_surchargee = true`, `net_a_payer_ttc = total_ttc + penalite_appliquee_tnd`
- **Given** une formule avec `modifiable_facture = false`
- **When** on tente une surcharge manuelle
- **Then** l'API rejette avec `403 Forbidden` (`ERR-FAC-PENALTY-LOCKED`).

### AC-FAC-04 — Génération Automatique de l'Échéancier, Immuabilité & PDF Légal Tunisien
- **Given** une facture validée avec une modalité de paiement en 3 tranches (`33.33 %` à `0 j`, `33.33 %` à `30 j`, `33.34 %` à `60 j`, `fin_de_mois = true`)
- **When** `POST /api/sales/invoices/{id}/validate` réussit
- **Then** 3 lignes sont insérées dans `com_echeancier_paiement` avec alignement fin de mois exact et `SUM(montant_tnd) === facture.net_a_payer_ttc` (au millime près)
- **And** `montant_lettres_fr` et `montant_lettres_ar` sont figés
- **And** `GET /api/sales/invoices/{id}/pdf` retourne un PDF valide (`application/pdf`, taille > 0) contenant MF société & client, ventilation TVA, FODEC, timbre, net à payer en chiffres et en toutes lettres
- **And** toute tentative de `PATCH /api/sales/invoices/{id}` après validation retourne `409 Conflict` (`ERR-FAC-IMMUTABLE`)
- **And** `commercial.invoice.validated` est publié sur `commercial.events`.

### AC-FAC-05 — Facturation par Commande (`POST /api/sales/invoices/from-order/{orderId}`) sur 80 % Livrés (`DELIVERED_ONLY`) vs Services (`ORDER_REMAINING`)
- **Cas 1 — Commande Matériel livrée à 80 % (y compris via BL multi-commandes) :**
  - **Given** une commande `CMD-MAT` (`reference_bc_client = "PO-MAT-88"`, `qte_commandee = "10.000"` sur `CL1`) livrée à hauteur de `"8.000"` (80 %) via deux BL validés `BL-1` (`"5.000"`, mono-commande) et `BL-2` (`"3.000"` pour `CMD-MAT` + `"4.000"` pour une autre commande `CMD-AUTRE` du même client)
  - **When** on appelle `POST /api/sales/invoices/from-order/{CMD-MAT.id}` (sans forcer `mode`, donc `DELIVERED_ONLY` par défaut)
  - **Then** un brouillon de facture `FAC-BC` est créé reprenant **uniquement les `"8.000"` unités livrées appartenant à `CMD-MAT`** (les `"4.000"` unités de `CMD-AUTRE` sur `BL-2` sont strictement exclues), lie automatiquement `BL-1` et `BL-2` dans `com_facture_bl` et chaque ligne via `bl_ligne_id` + `commande_ligne_id`, rattache `commande_id = CMD-MAT.id`, et porte le `reference_bc_client = "PO-MAT-88"`
  - **When** `FAC-BC` est validée
  - **Then** `BL-1` passe à `FACTURE`, `BL-2` passe à `FACTURE_PARTIELLEMENT` (la ligne `CMD-AUTRE` reste facturable), `CL1.qte_facturee` passe à `"8.000"`, et le PDF de `FAC-BC` imprime visiblement **`PO-MAT-88`** et les N° `BL-1`, `BL-2`.
- **Cas 2 — Commande Services sans aucun BL (`ORDER_REMAINING`) :**
  - **Given** une commande `CMD-SRV` (`reference_bc_client = "PO-SRV-12"`, `qte_commandee = "1.000"`, aucun BL lié)
  - **When** on appelle `POST /api/sales/invoices/from-order/{CMD-SRV.id}` (sans forcer `mode`)
  - **Then** le service sélectionne automatiquement `mode = ORDER_REMAINING`, génère le brouillon pour `"1.000"` avec `commande_ligne_id` renseigné (`bl_ligne_id = null`), et empêche toute double facturation ultérieure (`ERR-CMD-OVER-INVOICING`).

### AC-FAC-06 — Facturation par BL Multi-Commandes (`POST /api/sales/invoices/from-delivery-notes`), Modalité Client par Défaut & Impression `reference_bc_client` sur PDF
- **Given** un client `CL-01` dont la modalité de paiement par défaut est `ref_client.modalite_paiement_id = MOD_60J`
- **And** deux BL validés du client `CL-01` couvrant deux commandes distinctes (`CMD-A` avec `reference_bc_client = "BC-CLI-A"`, modalité `MOD_30J` ; `CMD-B` avec `reference_bc_client = "BC-CLI-B"`, modalité `MOD_COMPTANT`)
- **When** on appelle `POST /api/sales/invoices/from-delivery-notes` avec `deliveryNoteIds = [BL-A.id, BL-B.id]` sans fournir `modalite_paiement_id`
- **Then** le brouillon de facture consolidée hérite par défaut de **`MOD_60J`** (`ref_client.modalite_paiement_id`), reste modifiable sur le brouillon avant validation (`PATCH /api/sales/invoices/{id}`), et expose `references_bc_client = ["BC-CLI-A", "BC-CLI-B"]`
- **When** la facture est validée (`POST /api/sales/invoices/{id}/validate`)
- **Then** `qte_facturee` est incrémenté atomiquement sur **chaque `com_bon_livraison_ligne` ET sur chaque `com_commande_ligne`** liée (`CMD-A` et `CMD-B`)
- **And** `GET /api/sales/invoices/{id}/pdf` imprime visiblement les deux références **`BC-CLI-A`** et **`BC-CLI-B`** ainsi que les N° des deux BL.

### AC-FAC-07 — Conversion Directe `Devis → Facture` Partielle puis `Devis → Commande` sur Reliquat Restant (Anti-Double Conversion) & Libération Brouillon
- **Given** un devis `DEV-2026-00050` au statut `VALIDE` (non expiré) pour le client `CL-01` contenant une ligne `DL1` (`ART-01`, `quantite = "10.000"`, `qte_commandee = "0.000"`, `qte_facturee_directe = "0.000"`)
- **When** un utilisateur (`invoice:create`) appelle `POST /api/sales/invoices/from-quote/{DEV.id}` avec `lines = [{ devisLigneId: DL1.id, quantite: 4 }]`
- **Then** un brouillon de facture `FAC_D1` est créé avec `devis_id = DEV.id`, `devis_ligne_id = DL1.id`, `quantite = "4.000"`, `DL1.qte_facturee_directe` passe atomiquement à `"4.000"` (`reliquat_devis = 10 - 0 - 4 = 6.000`), et `DEV-2026-00050.statut` passe à **`CONVERTI_PARTIELLEMENT`**
- **When** on tente une nouvelle facturation directe depuis ce devis pour `quantite = 7` sur `DL1` (`7 > reliquat_devis = 6`)
- **Then** l'API rejette avec `400 Bad Request` (`ERR-FAC-EXCEEDS-QUOTE`)
- **When** on convertit le reliquat restant du devis en commande (`POST /api/sales/quotes/{DEV.id}/convert-to-order`) pour `quantite = "6.000"` sur `DL1`
- **Then** la commande est créée, `DL1.qte_commandee` passe à `"6.000"`, `reliquat_devis = 10 - 6 - 4 = 0.000`, et `DEV-2026-00050.statut` bascule atomiquement à **`CONVERTI`** (toute conversion supplémentaire en commande ou facture directe est rejetée avec `409 Conflict`, `ERR-DEV-ALREADY-CONVERTED`)
- **When** sur un second devis `DEV_EXP` expiré (`expiration_debloquee = false`), on tente `POST /api/sales/invoices/from-quote/{DEV_EXP.id}`
- **Then** l'API rejette avec `409 Conflict` (`ERR-CMD-002`)
- **When** la facture brouillon `FAC_D1` (au statut `EN_COURS`, non validée) est supprimée/annulée (`DELETE /api/sales/invoices/{FAC_D1.id}`)
- **Then** `DL1.qte_facturee_directe` est libérée atomiquement à `"0.000"` (`reliquat_devis` redevient `"4.000"`) et `DEV-2026-00050.statut` est réajusté automatiquement à **`CONVERTI_PARTIELLEMENT`** (ou **`VALIDE`** si `qte_commandee === 0` et `qte_facturee_directe === 0` sur toutes les lignes).

### AC-FAC-08 — Option `Facture valant Bon de Livraison` (`valant_bl`), Pré-Remplissage Intelligent, Conflit BL & PDF Légal
- **Cas 1 — Pré-remplissage intelligent & édition en brouillon :**
  - **Given** un article bien matériel `ART-MAT-01` et un article prestation de service `ART-SRV-01`
  - **When** on crée une facture vierge (`POST /api/sales/invoices`), depuis un Devis (`POST /api/sales/invoices/from-quote/{id}`), ou depuis une Commande sans BL (`mode = ORDER_REMAINING`) contenant `ART-MAT-01` sans imposer `valant_bl`
  - **Then** `valant_bl` est initialisé par défaut à **`true`** et reste modifiable librement via `PATCH /api/sales/invoices/{id}` tant que la facture est au statut brouillon (`EN_COURS`)
  - **When** on crée une facture ne contenant que `ART-SRV-01` (service pur) sans imposer `valant_bl`
  - **Then** `valant_bl` est initialisé à **`false`** (et reste modifiable en brouillon).
- **Cas 2 — Rendu PDF conditionnel (`GET /api/sales/invoices/{id}/pdf`) :**
  - **Given** une facture validée `FAC_VBL` avec `valant_bl = true` et une facture validée `FAC_STD` avec `valant_bl = false`
  - **When** on télécharge `GET /api/sales/invoices/{FAC_VBL.id}/pdf?lang=fr` et `?lang=ar`
  - **Then** le PDF porte le titre **« FACTURE / BON DE LIVRAISON »** (FR) / **« فاتورة / وصل تسليم »** (AR) et inclut en bas de page le **double cadre signature & cachet de réception client** avec champ **date de réception**
  - **When** on télécharge `GET /api/sales/invoices/{FAC_STD.id}/pdf?lang=fr` et `?lang=ar`
  - **Then** le PDF porte le titre standard **« FACTURE »** (FR) / **« فاتورة »** (AR) sans le double cadre de réception BL.
- **Cas 3 — Rejet `valant_bl = true` sur facture issue de BL (`ERR-FAC-VALANT-BL-CONFLICT`) :**
  - **Given** une facture `FAC_BL` créée depuis un ou plusieurs BL (`POST /api/sales/invoices/from-delivery-notes` ou `from-order` en mode `DELIVERED_ONLY`, `com_facture_bl` non vide)
  - **Then** `FAC_BL.valant_bl` est forcé à **`false`**
  - **When** un utilisateur tente d'activer `valant_bl = true` via `PATCH /api/sales/invoices/{FAC_BL.id}`
  - **Then** l'API rejette avec `400 Bad Request` (`ERR-FAC-VALANT-BL-CONFLICT`).

### AC-FAC-09 — Duplication en 1 Clic d'une Facture Vierge `ANNULEE_PAR_AVOIR` (`POST /api/sales/invoices/{id}/duplicate`)
- **Given** une facture vierge `FAC-V1` (créée sans Devis, ni BC, ni BL : `devis_id = null`, `commande_id = null`, `com_facture_bl` vide, `bl_ligne_id = commande_ligne_id = devis_ligne_id = null`), portant `valant_bl = true`, `modalite_paiement_id = MOD_30J`, `notes = "Prestation annuelle"`, et 2 lignes d'articles, passée au statut **`ANNULEE_PAR_AVOIR`** suite à un avoir total
- **When** un utilisateur disposant de `invoice:create` appelle `POST /api/sales/invoices/{FAC-V1.id}/duplicate`
- **Then** l'API répond `201 Created` avec une nouvelle facture brouillon `FAC-V2` :
  - `statut_facture = EN_COURS` et identifiant temporaire non séquentiel (`BROUIL-FAC-*`)
  - `date_facture = today` (date du jour)
  - reprend à l'identique `client_id`, `modalite_paiement_id = MOD_30J`, `valant_bl = true`, `notes = "Prestation annuelle"` et les 2 lignes (articles, désignations, quantités, PU HT, remises, TVA, FODEC)
  - ne recopie **aucun** lien source (`devis_id = null`, `commande_id = null`, `com_facture_bl` vide, `bl_ligne_id = null`, `commande_ligne_id = null`, `devis_ligne_id = null`)
  - recalcule les totaux via `@repo/fiscal-tn` à la date du jour et publie `commercial.invoice.created` (`duplicated_from_invoice_id = FAC-V1.id`)
- **When** on tente de dupliquer une facture issue d'un BL/BC/Devis
- **Then** la facture dupliquée est également purgée de tout lien source (`devis_id = commande_id = null`, `com_facture_bl` vide, `bl_ligne_id = commande_ligne_id = devis_ligne_id = null`), empêchant toute double facturation de la source d'origine
- **And** lors de la validation de `FAC-V2` (`POST /api/sales/invoices/{FAC-V2.id}/validate`), les contrôles normaux de statut client, exercice fiscal `OPEN` et encours s'appliquent intégralement.

---

## 7. Cycle de Vie Avoirs Clients (`PROC-04` — `/api/sales/credit-notes`)

### AC-AV-01 — Avoir Partiel Multi-Factures, Contrôle Plafond & Séparation Avoirs / Règlements
- **Given** deux factures validées `F1` (`net_a_payer_ttc = 500.000`, `montant_avoirs_tnd = 0.000`, `montant_regle_tnd = 0.000`, `reliquat_tnd = 500.000`) et `F2` (`net_a_payer_ttc = 300.000`, `montant_avoirs_tnd = 0.000`, `montant_regle_tnd = 0.000`, `reliquat_tnd = 300.000`) du même client `CL-01`
- **When** on crée et valide un avoir financier `PARTIAL` de `450.000 TND` affecté à hauteur de `300.000` sur `F1` et `150.000` sur `F2`
- **Then** l'avoir obtient un numéro sans trou `AV-2026-00001`, passe au statut `LETTRE`
- **And** `F1` reste `statut = VALIDEE`, `statut_reglement = NON_REGLEE` (jamais `REGLEE_PARTIELLEMENT`), avec `montant_avoirs_tnd = "300.000"`, `montant_regle_tnd = "0.000"`, `reliquat_tnd = "200.000"`
- **And** `F2` reste `statut = VALIDEE`, `statut_reglement = NON_REGLEE` (jamais `REGLEE_PARTIELLEMENT`), avec `montant_avoirs_tnd = "150.000"`, `montant_regle_tnd = "0.000"`, `reliquat_tnd = "150.000"`
- **And** `ref_client.encours_consomme_tnd` diminue de `450.000`, et `commercial.credit_note.validated` est publié
- **When** on tente ensuite de créer un nouvel avoir affectant `250.000` sur `F1` (`300 + 250 = 550 > 500`)
- **Then** l'API rejette avec `400 Bad Request` (`ERR-AV-EXCEEDS-INVOICE`).

### AC-AV-02 — Blocage Annulation de Validation Facture dès qu'un Avoir est Lié
- **Given** la facture `F1` sur laquelle un avoir validé a été affecté (`montant_avoirs_tnd > 0.000`)
- **When** un utilisateur (`invoice:cancel_validation`) tente `POST /api/sales/invoices/{F1.id}/cancel-validation`
- **Then** l'API rejette avec `409 Conflict` (`ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE`).

### AC-AV-03 — Avoir Total (`ANNULEE_PAR_AVOIR`) & Avoir Partiel Combiné à un Règlement Réel
- **Cas 1 — Avoir Total (ou cumul d'avoirs couvrant 100 % avec `montant_regle_tnd = 0.000`) :**
  - **Given** une facture validée `F3` (`net_a_payer_ttc = 217.342`, `montant_avoirs_tnd = 0.000`, `montant_regle_tnd = 0.000`, `reliquat_tnd = 217.342`) comportant 2 tranches `NON_REGLEE` dans `com_echeancier_paiement`
  - **When** on valide un avoir `FULL` (ou un cumul d'avoirs) affectant `217.342` sur `F3`
  - **Then** `F3.statut` passe à **`ANNULEE_PAR_AVOIR`**, `F3.statut_reglement` passe à **`ANNULEE_PAR_AVOIR`** (jamais `REGLEE_TOTALEMENT`), `F3.montant_avoirs_tnd = "217.342"`, `F3.montant_regle_tnd = "0.000"`, `F3.reliquat_tnd = "0.000"`
  - **And** les 2 tranches non réglées de `com_echeancier_paiement` passent au statut **`ANNULEE`**
  - **And** `ref_client.encours_consomme_tnd` est décrémenté de `217.342`.
- **Cas 2 — Avoir Partiel combiné à des règlements réels :**
  - **Given** une facture validée `F4` (`net_a_payer_ttc = 500.000`) ayant reçu un avoir partiel validé de `100.000` (`montant_avoirs_tnd = "100.000"`, `montant_regle_tnd = "0.000"`, `reliquat_tnd = "400.000"`, `statut = VALIDEE`, `statut_reglement = NON_REGLEE`)
  - **When** un règlement réel de `150.000` est enregistré sur `F4` (`montant_regle_tnd = "150.000"`, `reliquat_tnd = "250.000"`)
  - **Then** `F4.statut` reste `VALIDEE` et `F4.statut_reglement` passe à **`REGLEE_PARTIELLEMENT`**
  - **When** un second règlement réel de `250.000` solde le reliquat (`montant_regle_tnd = "400.000"`, `reliquat_tnd = "0.000"`)
  - **Then** `F4.statut` reste `VALIDEE` et `F4.statut_reglement` passe à **`REGLEE_TOTALEMENT`** (invariant vérifié : `500.000 - 100.000 - 400.000 = 0.000`).

### AC-AV-04 — Regroupement & Refacturation Complète (`2 Commandes → 3 BL → 2 Factures → 2 Avoirs FULL avec reouvrir_source = true → 1 Facture Consolidée`) & Cohérence Exacte de l'Encours
- **Given** un client actif `CL-01` avec `encours_consomme_tnd = "0.000"`, `STAMP_DUTY_MILLIMES = 1000` (`1.000 TND`), TVA `19 %` (hors FODEC)
- **And** deux commandes ouvertes de `CL-01` :
  - `CMD-1` : ligne `CL1` (`ART-01`, `qte_commandee = "10.000"`, `PU HT = 100.000`, soit `1190.000 TND TTC`)
  - `CMD-2` : ligne `CL2` (`ART-02`, `qte_commandee = "5.000"`, `PU HT = 200.000`, soit `1190.000 TND TTC`)
  *(encours client après création des 2 commandes = `"2380.000"`)*
- **And** trois BL validés livrant 100 % des deux commandes :
  - `BL-1` (`qte_livree = "4.000"` sur `CL1`), `BL-2` (`qte_livree = "6.000"` sur `CL1`), `BL-3` (`qte_livree = "5.000"` sur `CL2`)
- **And** deux factures validées initialement :
  - `FAC-1` facturant `BL-1` + `BL-2` (`1190.000 + 1.000 timbre = 1191.000 TND`) → `BL-1` et `BL-2` passent `FACTURE`, `CL1.qte_facturee = "10.000"`
  - `FAC-2` facturant `BL-3` (`1190.000 + 1.000 timbre = 1191.000 TND`) → `BL-3` passe `FACTURE`, `CL2.qte_facturee = "5.000"`
  *(encours client après validation de `FAC-1` et `FAC-2` = `"2382.000"`, zéro double comptage)*
- **When** l'utilisateur crée et valide deux avoirs totaux (`type_avoir = FULL`, `refund_stamp_duty = true`, **`reouvrir_source_pour_refacturation = true`**) :
  - `AV-1` imputant `FAC-1` (`1191.000 TND`)
  - `AV-2` imputant `FAC-2` (`1191.000 TND`)
- **Then** dans la même transaction ACID que chaque validation d'avoir :
  - `FAC-1` et `FAC-2` passent au statut `ANNULEE_PAR_AVOIR` (`reliquat_tnd = "0.000"`)
  - `BL-1`, `BL-2` et `BL-3` voient toutes leurs lignes ramenées à `qte_facturee = "0.000"` et repassent atomiquement au statut **`VALIDE`** (« À facturer »)
  - `CL1.qte_facturee` et `CL2.qte_facturee` sur `CMD-1` et `CMD-2` reviennent atomiquement à **`"0.000"`**
  - `AV-1` et `AV-2` enregistrent `sources_reouvertes = true`, `sources_reouvertes_at`, `sources_reouvertes_par`
  - `ref_client.encours_consomme_tnd` est recalculé exactement à **`"2380.000"`** (engagement réel des marchandises livrées en attente de refacturation — ni tombé à `0.000`, ni doublé)
  - Chaque événement Kafka `commercial.credit_note.validated` porte `reouvrirSourcePourRefacturation = true`, `sourcesReouvertes = true`, `reopenedDeliveryNoteIds` (`[BL-1.id, BL-2.id]` pour `AV-1`, `[BL-3.id]` pour `AV-2`) et `reopenedOrderIds` (`[CMD-1.id]` pour `AV-1`, `[CMD-2.id]` pour `AV-2`)
- **When** l'utilisateur crée une **unique facture consolidée** `FAC-CONSO` via `POST /api/sales/invoices/from-delivery-notes` avec `deliveryNoteIds = [BL-1.id, BL-2.id, BL-3.id]` puis la valide
- **Then** `FAC-CONSO` reprend les 3 BL pour un total de `2380.000 + 1.000 (un seul timbre) = 2381.000 TND`
- **And** `BL-1`, `BL-2` et `BL-3` repassent à **`FACTURE`**, `CL1.qte_facturee = "10.000"`, `CL2.qte_facturee = "5.000"`
- **And** `ref_client.encours_consomme_tnd` vaut exactement **`"2381.000"`** (zéro double comptage, zéro dérive).

### AC-AV-05 — Avoir Partiel Quantitatif (`PARTIAL`) avec `reouvrir_source_pour_refacturation = true` Réouvrant un BL en `FACTURE_PARTIELLEMENT`
- **Given** une commande `CMD-P` (`CL1`, `qte_commandee = "10.000"`), un BL validé `BL-P` (`BLL1`, `qte_livree = "10.000"`) et une facture validée `FAC-P` facturant les `"10.000"` unités (`BL-P.statut = FACTURE`, `BLL1.qte_facturee = "10.000"`, `CL1.qte_facturee = "10.000"`)
- **When** on crée et valide un avoir **`PARTIAL`** quantitatif (`nature_avoir = QUANTITATIF`, **`reouvrir_source_pour_refacturation = true`**) portant sur `"4.000"` unités liées explicitement via `facture_ligne_id = FL1.id`
- **Then** dans la même transaction ACID :
  - `BLL1.qte_facturee` est décrémentée de `"4.000"` pour passer à **`"6.000"`** (plancher `0.000`)
  - `CL1.qte_facturee` est décrémentée de `"4.000"` pour passer à **`"6.000"`** (plancher `0.000`)
  - `BL-P.statut` repasse automatiquement de `FACTURE` à **`FACTURE_PARTIELLEMENT`** (`0 < 6.000 < 10.000`)
  - `sources_reouvertes = true`, `sources_reouvertes_at` et `sources_reouvertes_par` sont renseignés
  - `commercial.credit_note.validated` inclut `reouvrirSourcePourRefacturation = true`, `sourcesReouvertes = true`, `reopenedDeliveryNoteIds = [BL-P.id]` et `reopenedOrderIds = [CMD-P.id]`
  - Un appel ultérieur à `POST /api/sales/invoices/from-delivery-notes` sur `[BL-P.id]` propose exactement le reliquat de **`"4.000"`** unités à refacturer, et la validation de cette nouvelle facture ramène `BL-P.statut` à `FACTURE` sans aucun écart d'encours.

### AC-AV-06 — Avoir avec `reouvrir_source_pour_refacturation = false` (Défaut — Retour Marchandise / Remise) Laissant les Sources Clôturées
- **Given** un BL validé `BL-RET` (`qte_livree = "5.000"`) intégralement facturé par `FAC-RET` (`BL-RET.statut = FACTURE`, `qte_facturee = "5.000"`, `FAC-RET.net_a_payer_ttc = "596.000"`, `encours_consomme_tnd = "596.000"`)
- **When** on crée et valide un avoir `FULL` (ou `PARTIAL`) sur `FAC-RET` sans cocher l'option (`reouvrir_source_pour_refacturation = false`, valeur par défaut)
- **Then** `BL-RET.statut` reste **`FACTURE`**, `com_bon_livraison_ligne.qte_facturee` et `com_commande_ligne.qte_facturee` restent strictement inchangées à **`"5.000"`**, et `com_avoir.sources_reouvertes` reste **`false`**
- **And** `ref_client.encours_consomme_tnd` diminue du montant crédité (`"0.000"` pour un avoir total)
- **And** `commercial.credit_note.validated` publie `reouvrirSourcePourRefacturation = false`, `sourcesReouvertes = false`, `reopenedDeliveryNoteIds = []`, `reopenedOrderIds = []`, `reopenedQuoteIds = []`.

### AC-AV-07 — Garde-fous `ERR-AVO-REOPEN-NO-SOURCE` & Immuabilité après Validation
- **Given** une facture vierge validée `FAC-DIR` créée sans aucun Devis, ni Commande, ni BL (`bl_ligne_id = null`, `commande_ligne_id = null`, `devis_ligne_id = null` sur toutes ses lignes)
- **When** on tente de créer (`POST /api/sales/credit-notes`) ou de modifier (`PATCH`) un avoir imputant `FAC-DIR` avec `reouvrir_source_pour_refacturation = true`
- **Then** l'API rejette avec `400 Bad Request` (`ERR-AVO-REOPEN-NO-SOURCE`)
- **Given** une facture validée `FAC-BL` issue d'un BL, d'une Commande ou d'un Devis
- **When** on tente de créer ou modifier un avoir **financier pur** (`type_avoir = PARTIAL`, `nature_avoir = FINANCIER`, sans lien quantité/`facture_ligne_id`) sur `FAC-BL` avec `reouvrir_source_pour_refacturation = true`
- **Then** l'API rejette avec `400 Bad Request` (`ERR-AVO-REOPEN-NO-SOURCE`)
- **Given** un avoir validé (`statut !== EN_COURS`)
- **When** un utilisateur tente de modifier `reouvrir_source_pour_refacturation` via `PATCH /api/sales/credit-notes/{id}`
- **Then** l'API rejette avec `409 Conflict`.

### AC-AV-08 — `Devis → Facture directe → Avoir` Réouvrant `qte_facturee_directe` et Recalculant `com_devis.statut`
- **Given** un devis `DEV-100` au statut `VALIDE` comportant une ligne `DL1` (`ART-01`, `quantite = "10.000"`, `qte_commandee = "0.000"`, `qte_facturee_directe = "0.000"`)
- **And** une facture directe validée `FAC-D` générée depuis `DEV-100` (`POST /api/sales/invoices/from-quote/{DEV-100.id}`) pour `"10.000"` unités (`devis_ligne_id = DL1.id`, `commande_ligne_id = null`) faisant passer `DL1.qte_facturee_directe` à `"10.000"` et `DEV-100.statut` à **`CONVERTI`**
- **When** on crée et valide un avoir **`PARTIAL`** quantitatif (`reouvrir_source_pour_refacturation = true`, `facture_ligne_id = FL1.id`, `quantite = "4.000"`)
- **Then** dans la même transaction ACID :
  - `DL1.qte_facturee_directe` est décrémentée à **`"6.000"`** (plancher `0.000`)
  - `DEV-100.statut` passe automatiquement de `CONVERTI` à **`CONVERTI_PARTIELLEMENT`** (reliquat disponible `= 4.000`)
  - `sources_reouvertes = true`, `reopenedQuoteIds = [DEV-100.id]` dans `commercial.credit_note.validated`
- **When** sur un second devis `DEV-101` intégralement facturé directement (`qte_commandee = "0.000"`, `qte_facturee_directe = "10.000"`, `statut = CONVERTI`), on valide un avoir **`FULL`** avec `reouvrir_source_pour_refacturation = true`
- **Then** `qte_facturee_directe` revient à **`"0.000"`** sur toutes les lignes, et `DEV-101.statut` repasse atomiquement à **`VALIDE`** (puisque `qte_commandee === 0` et `qte_facturee_directe === 0` partout) et redevient immédiatement facturable ou convertible en commande.

### AC-AV-09 — `BC → Facture directe → Avoir` Réouvrant `com_commande_ligne.qte_facturee` Sans Toucher `com_devis_ligne.qte_commandee`
- **Given** un devis `DEV-200` (`DL1`, `quantite = "10.000"`) converti en commande `CMD-200` (`CL1`, `devis_ligne_id = DL1.id`, `qte_commandee = "10.000"`, `DL1.qte_commandee = "10.000"`, `DEV-200.statut = CONVERTI`)
- **And** une facture directe validée `FAC-BC` issue de `CMD-200` en mode `ORDER_REMAINING` sans BL (`commande_ligne_id = CL1.id`, `bl_ligne_id = null`, `CL1.qte_facturee = "10.000"`)
- **When** on crée et valide un avoir **`FULL`** sur `FAC-BC` avec **`reouvrir_source_pour_refacturation = true`**
- **Then** dans la même transaction ACID :
  - `CL1.qte_facturee` est décrémentée à **`"0.000"`** (plancher `0.000`) et `CMD-200` redevient immédiatement facturable pour `"10.000"` unités
  - **`DL1.qte_commandee` reste strictement inchangée à `"10.000"`** et `DEV-200.statut` reste **`CONVERTI`** (le BC existe toujours)
  - `sources_reouvertes = true` et `commercial.credit_note.validated` inclut `reopenedOrderIds = [CMD-200.id]` et `reopenedQuoteIds = []`.

### AC-AV-10 — Rattrapage a Posteriori (`POST /api/sales/credit-notes/{id}/reopen-sources`) & Rejet `409` sur 2ᵉ Tentative
- **Given** un avoir `AV-RETRO` déjà validé (`statut = VALIDEE`) sur une facture issue d'un BL `BL-R` et d'une commande `CMD-R` (ou d'un devis `DEV-R`), créé initialement avec `reouvrir_source_pour_refacturation = false` (`sources_reouvertes = false`)
- **When** un utilisateur **sans** la permission `credit_note:reopen_sources` appelle `POST /api/sales/credit-notes/{AV-RETRO.id}/reopen-sources`
- **Then** `api-gateway` rejette avec `403 Forbidden`
- **When** un utilisateur habilité `credit_note:reopen_sources` appelle `POST /api/sales/credit-notes/{AV-RETRO.id}/reopen-sources` avec `motif = "Oubli"` (< 10 caractères)
- **Then** l'API rejette avec `400 Bad Request`
- **When** cet utilisateur appelle `POST /api/sales/credit-notes/{AV-RETRO.id}/reopen-sources` avec `motif = "Oubli de cocher la réouverture lors de la validation — refacturation groupée demandée par le client"`
- **Then** dans une transaction ACID :
  - les compteurs sources (`com_bon_livraison_ligne.qte_facturee` + `com_bon_livraison.statut`, `com_commande_ligne.qte_facturee`, et/ou `com_devis_ligne.qte_facturee_directe` + `com_devis.statut`) sont libérés exactement comme à la validation ;
  - `AV-RETRO` enregistre `sources_reouvertes = true`, `sources_reouvertes_at`, `sources_reouvertes_par = user.id`, `motif_reouverture_sources` ;
  - `ref_client.encours_consomme_tnd` est recalculé atomiquement sans double comptage ;
  - l'événement Kafka **`commercial.credit_note.sources_reopened`** est publié sur `commercial.events` ;
- **When** un utilisateur tente un **2ᵉ appel** à `POST /api/sales/credit-notes/{AV-RETRO.id}/reopen-sources` sur le même avoir
- **Then** l'API rejette strictement avec **`409 Conflict` (`ERR-AVO-SOURCES-ALREADY-REOPENED`)** et aucun compteur n'est décrémenté une seconde fois.

---

## 8. Isolation Multi-Tenant & RBAC

### AC-SEC-01 — Isolation Cross-Tenant Stricte sur Tous les Modules Ventes
- **Given** un `Tenant A` et un `Tenant B` authentifiés
- **When** un utilisateur du `Tenant A` tente de lire (`GET`), modifier (`PATCH`), valider (`POST .../validate`), annuler (`POST .../cancel`), télécharger le PDF (`GET .../pdf`) d'un Devis, d'une Commande, d'un Bon de Livraison / PV, d'une Facture ou d'un Avoir appartenant au `Tenant B`, ou de référencer un `client_id` / `article_id` / `bon_livraison_id` / `facture_id` du `Tenant B` lors d'un `POST`
- **Then** l'API retourne systématiquement `404 Not Found` sans aucune fuite de données ni d'existence.

### AC-SEC-02 — Contrôle RBAC Granulaire sur `api-gateway`
- **Given** un utilisateur possédant `sales:read` et `invoice:create` mais **pas** `invoice:validate` ni `order:unblock_credit`
- **When** il appelle `POST /api/sales/invoices/{id}/validate` ou `POST /api/sales/orders/{id}/unblock-credit`
- **Then** `api-gateway` rejette la requête avec `403 Forbidden` avant d'atteindre `commercial-service`.

---

## 9. Parcours UX Haute Ergonomie (`apps/erp-web`)

### AC-UX-01 — Menu Parent « Ventes » RBAC, KPIs & Onglets Filtres Rapides
- **Given** un utilisateur connecté disposant de `menu:sales` et `sales:read`
- **When** il navigue sur `/sales/quotes`, `/sales/orders`, `/sales/delivery-notes`, `/sales/invoices` ou `/sales/credit-notes`
- **Then** le menu accordéon **Ventes** (`المبيعات` en AR) s'ouvre automatiquement, affiche l'entrée **Bons de Livraison** entre Commandes et Factures ainsi que les badges compteurs sur les documents en attente d'action, et chaque liste affiche ses 4 cartes KPIs, ses onglets filtres rapides en 1 clic et ses actions contextuelles directes en ligne (protégées par `<Can>`).

### AC-UX-02 — Workspace Plein Écran Clavier-First, Jauge Encours & `@repo/fiscal-tn` Live
- **Given** l'éditeur plein écran d'un nouveau Devis ou d'une nouvelle Facture
- **When** l'utilisateur sélectionne un client dans le combobox d'autocomplétion
- **Then** la jauge visuelle d'encours et le badge fiscal (TVA / Suspension TVA) s'affichent immédiatement
- **When** il sélectionne un article et saisit la quantité au clavier (`Tab` / `Entrée`)
- **Then** le PU HT résolu (avec tooltip d'origine tarifaire et cadenas si verrouillé sur facture), la TVA et le récapitulatif financier sticky (Brut HT, Remises, Net HT, FODEC, Ventilation TVA, Timbre, Net à payer TTC et montant en lettres) se mettent à jour instantanément sans latence réseau via `@repo/fiscal-tn`, et `Entrée` en fin de ligne crée et focalise la ligne suivante.

### AC-UX-03 — Conformité FR/AR RTL, Isolation LTR & Dark/Light Mode
- **Given** l'application basculée en Arabe (`dir="rtl"`) et en mode Sombre (`.dark`)
- **When** l'utilisateur consulte le workspace Facture et le tiroir d'aperçu PDF
- **Then** zéro texte en dur n'apparaît, toutes les mises en page s'inversent proprement via les propriétés logiques Tailwind, tous les montants TND (3 décimales), codes articles, MF et numéros légaux (`FAC-2026-00001`) restent strictement orientés `dir="ltr"` avec `tabular-nums`, et le contraste WCAG AA est respecté.

### AC-UX-04 — Filtres, KPIs & Badges des Factures Impactées par Avoir (`/sales/invoices`)
- **Given** un jeu de factures comprenant une facture `F_ANN` au statut `ANNULEE_PAR_AVOIR` et une facture `F_PART` au statut `VALIDEE` avec `montant_avoirs_tnd = "100.000"`, `montant_regle_tnd = "0.000"`, `reliquat_tnd = "400.000"`
- **When** l'utilisateur consulte `/sales/invoices` et clique sur les onglets/filtres *« Réglées »* et *« Impayées / Échues »*
- **Then** `F_ANN` n'apparaît ni dans *« Réglées »*, ni dans *« Impayées / Échues »*, et n'est comptabilisée ni dans le KPI *Encaissées*, ni dans le KPI *Impayées / Échues*
- **When** l'utilisateur sélectionne l'onglet/filtre dédié *« Annulées par avoir »* (ou consulte *« Toutes »*)
- **Then** `F_ANN` s'affiche avec le badge dédié **« Annulée par avoir »** (traduit FR/AR)
- **And** `F_PART` affiche un indicateur discret du montant déjà crédité par avoir (`100.000 TND`) en complément du reliquat net à régler (`400.000 TND`, `dir="ltr" tabular-nums`).

### AC-UX-05 — Ergonomie Bons de Livraison : Création depuis Commande, Consolidation Multi-BL & Switch BL / PV
- **Given** un utilisateur sur la liste ou le workspace Commandes (`EN_COURS` ou `LIVREE_PARTIELLEMENT`)
- **When** il clique sur **« Livrer (Créer BL) »**
- **Then** le workspace plein écran BL s'ouvre pré-rempli avec le reliquat livrable de la commande, un switch `Bon de Livraison` / `PV de Réception` (masquant instantanément les champs transport/chauffeur/véhicule en mode `PV_RECEPTION`) et un toggle `Imprimer valorisé` initialisé depuis `BL_IMPRESSION_VALORISEE_DEFAUT`
- **Given** la liste `/sales/delivery-notes` contenant 2 BL validés du même client
- **When** l'utilisateur coche les 2 BL dans la DataTable
- **Then** une barre/bouton flottant **« Facturer les 2 BL sélectionnés »** apparaît et redirige après appel à `POST /api/sales/invoices/from-delivery-notes` vers le workspace de la facture consolidée pré-remplie.

### AC-UX-06 — Divulgation Progressive B2B (Conversion Devis 1-Clic, Import Lignes Commandes sur BL, Facturation Intelligente sur Commande)
- **Given** un devis `VALIDE` ou `CONVERTI_PARTIELLEMENT` dans `/sales/quotes/:id`
- **When** l'utilisateur clique sur **« Convertir en commande »**
- **Then** un tiroir/modale léger s'ouvre avec le champ **`N° BC Client` (`reference_bc_client`)** en haut et **tous les reliquats pré-cochés à 100 %**, permettant soit une conversion totale en 1 clic, soit l'ajustement rapide des cases/quantités pour un BC partiel
- **Given** un brouillon de BL dans `/sales/delivery-notes/new` pour un client ayant 2 commandes ouvertes (`CMD-1` / `BC-CLI-1`, `CMD-2` / `BC-CLI-2`)
- **When** l'utilisateur clique sur **« Importer des lignes de commandes »**
- **Then** seules les lignes livrables du client s'affichent, **groupées par `N° Commande` / `N° BC Client`**, permettant de constituer un BL multi-commandes sans quitter le workspace
- **Given** une commande dans `/sales/orders/:id`
- **When** l'utilisateur clique sur **« Facturer »**
- **Then** le mode adapté est pré-sélectionné automatiquement (`DELIVERED_ONLY` si des BL validés non facturés existent, sinon `ORDER_REMAINING` pour les services), et un sélecteur de mode n'est affiché que lorsqu'un choix réel existe entre quantités livrées par BL et reliquat commande directe.

### AC-UX-07 — Split Button & Modale de Sélection Unifiée (Mode « Tirage » / Pull) sur Commandes, BL & Factures
- **Given** un utilisateur connecté naviguant successivement sur `/sales/orders`, `/sales/delivery-notes` et `/sales/invoices` (en mode FR LTR et AR RTL)
- **When** il clique sur la partie principale du **Split Button** (`+ Nouvelle Commande`, `+ Nouveau BL / PV`, `+ Nouvelle Facture`)
- **Then** le workspace de création vierge correspondant s'ouvre immédiatement sans étape intermédiaire
- **When** il ouvre le menu déroulant `▾` (Radix `DropdownMenu`, navigable au clavier) sur chacune des 3 listes
- **Then** les entrées exactes suivantes s'affichent (traduites FR/AR, sans texte en dur, propriétés logiques RTL) :
  - **Commandes :** *Commande vierge*, *Depuis un Devis*
  - **Bons de Livraison :** *BL / PV vierge*, *Depuis une ou plusieurs Commandes*
  - **Factures :** *Facture vierge*, *Depuis un Devis*, *Depuis une Commande*, *Depuis un ou plusieurs BL*
- **When** il choisit *Depuis un Devis* sur Commandes (ou *Depuis une ou plusieurs Commandes* sur BL, ou *Depuis un ou plusieurs BL* sur Factures)
- **Then** la **modale / tiroir de sélection unifié** s'ouvre avec :
  - le **focus clavier automatique** sur la barre de recherche instantanée (N° document, N° BC Client, Client, MF) ;
  - un **filtre Client** en haut qui se **verrouille automatiquement** sur le client du 1er document coché en mode multi-commandes ou multi-BL ;
  - les lignes éligibles **pré-cochées à 100 % du reliquat**, avec quantités éditables (`dir="ltr" tabular-nums`) **plafonnées en temps réel** au reliquat disponible ;
  - le champ **`N° BC Client`** directement accessible dans la modale pour le tirage `Devis → Commande`.

### AC-UX-08 — Workspace Avoirs & Factures : Réouverture des Sources (Brouillon & Rattrapage), Badge Liens & Duplication Facture
- **Given** un utilisateur dans le workspace **Avoirs Clients** (`/sales/credit-notes/new` ou brouillon `EN_COURS`, testé en **FR LTR**, **AR RTL**, **Light** et **Dark**)
- **When** il sélectionne une facture vierge sans aucun Devis, BC ni BL rattaché (ou bascule en avoir financier pur)
- **Then** le switch **`Réouvrir les documents sources (Devis / BC / BL) pour refacturation`** est masqué (ou désactivé avec explication i18n, zéro texte en dur)
- **When** il sélectionne une ou plusieurs factures rattachées à un Devis, une Commande (BC) ou un BL (avoir `FULL` ou `PARTIAL` quantitatif)
- **Then** le switch **`Réouvrir les documents sources (Devis / BC / BL) pour refacturation`** s'affiche (décoché par défaut, `<Label>` sans astérisque obligatoire, propriétés logiques Tailwind `ms-*`/`me-*`) accompagné d'une **aide contextuelle courte** distinguant les deux usages (*coché : correction / regroupement → sources facturables* ; *décoché : retour marchandise ou remise → sources clôturées*)
- **When** un avoir déjà validé (`VALIDEE`) comporte `sources_reouvertes === false` sur une facture issue d'un Devis, BC ou BL, et est consulté par un utilisateur détenant `credit_note:reopen_sources`
- **Then** le bouton **`Réouvrir les sources pour refacturation`** s'affiche et ouvre une modale avec aperçu des documents sources impactés et champ **`Motif`** (`<Label required />`, `aria-required="true"`, min 10 car., légende `* Champs obligatoires` / `* حقول إلزامية`, zéro `*` en dur dans i18n)
- **When** `sources_reouvertes === true` (après validation avec switch activé ou après rattrapage a posteriori)
- **Then** le bouton de rattrapage n'est plus affiché et un **badge vert discret** (tokens sémantiques Light/Dark, RTL) affiche les **liens cliquables** vers chaque Devis (`/sales/quotes/:id`), BC (`/sales/orders/:id`) et BL (`/sales/delivery-notes/:id`) réouvert avec son numéro légal strictement isolé en `dir="ltr" tabular-nums`
- **Given** un utilisateur disposant de `invoice:create` sur la liste `/sales/invoices` ou le workspace d'une facture `ANNULEE_PAR_AVOIR`, `VALIDEE` ou `ANNULEE`
- **When** il clique sur **`Dupliquer en nouvelle facture`**
- **Then** l'application appelle `POST /api/sales/invoices/{id}/duplicate` et redirige directement vers le workspace du nouveau brouillon créé (`/sales/invoices/:newId`).
