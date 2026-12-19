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

### AC-DEV-03 — Conversion Devis → Commande & Blocage si Expiré
- **Given** un devis `VALIDE` dont `date_expiration >= today`
- **When** on appelle `POST /api/sales/quotes/{id}/convert-to-order`
- **Then** une commande `CMD-2026-00001` est créée avec `devis_id = devis.id`, toutes les lignes/prix/modalités sont hérités, et le devis passe atomiquement à `CONVERTI` (toute 2e tentative retourne `409 Conflict`, `ERR-DEV-ALREADY-CONVERTED`)
- **Given** un devis `VALIDE` dont `date_expiration < today`
- **When** on tente `POST /api/sales/quotes/{id}/convert-to-order`
- **Then** l'API rejette avec `409 Conflict` (`ERR-CMD-002` / `ERR-DEV-EXPIRED`).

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

## 5. Cycle de Vie Factures Clients (`PROC-04` — `/api/sales/invoices`)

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

---

## 6. Cycle de Vie Avoirs Clients (`PROC-04` — `/api/sales/credit-notes`)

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

---

## 7. Isolation Multi-Tenant & RBAC

### AC-SEC-01 — Isolation Cross-Tenant Stricte sur Tous les Modules Ventes
- **Given** un `Tenant A` et un `Tenant B` authentifiés
- **When** un utilisateur du `Tenant A` tente de lire (`GET`), modifier (`PATCH`), valider (`POST .../validate`), télécharger le PDF (`GET .../pdf`) d'un Devis, d'une Commande, d'une Facture ou d'un Avoir appartenant au `Tenant B`, ou de référencer un `client_id` / `article_id` / `facture_id` du `Tenant B` lors d'un `POST`
- **Then** l'API retourne systématiquement `404 Not Found` sans aucune fuite de données ni d'existence.

### AC-SEC-02 — Contrôle RBAC Granulaire sur `api-gateway`
- **Given** un utilisateur possédant `sales:read` et `invoice:create` mais **pas** `invoice:validate` ni `order:unblock_credit`
- **When** il appelle `POST /api/sales/invoices/{id}/validate` ou `POST /api/sales/orders/{id}/unblock-credit`
- **Then** `api-gateway` rejette la requête avec `403 Forbidden` avant d'atteindre `commercial-service`.

---

## 8. Parcours UX Haute Ergonomie (`apps/erp-web`)

### AC-UX-01 — Menu Parent « Ventes » RBAC, KPIs & Onglets Filtres Rapides
- **Given** un utilisateur connecté disposant de `menu:sales` et `sales:read`
- **When** il navigue sur `/sales/quotes`, `/sales/orders`, `/sales/invoices` ou `/sales/credit-notes`
- **Then** le menu accordéon **Ventes** (`المبيعات` en AR) s'ouvre automatiquement, affiche les badges compteurs sur les documents en attente d'action, et chaque liste affiche ses 4 cartes KPIs, ses onglets filtres rapides en 1 clic et ses actions contextuelles directes en ligne (protégées par `<Can>`).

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
