# Critères d'Acceptation — 04 : Trésorerie & Encaissements (`04-payments-collections`)

- **Spécification associée :** [spec.md](./spec.md)
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml)
- **Convention de test :** Chaque scénario ci-dessous constitue un contrat vérifiable par tests unitaires, d'intégration API (`commercial-service` / `api-gateway`), de non-régression fiscale (`@repo/fiscal-tn`) et E2E UI (`apps/erp-web`).

---

## 1. Bloc A — Comptes de Trésorerie (`ref_compte_tresorerie` & `tres_mouvement_compte`)

### AC-TREAS-01 : Création d'un compte Caisse (sans session) et d'un compte Banque
- **Given** un utilisateur authentifié du `Tenant A` disposant de `treasury:accounts_manage`
- **When** il crée un compte `CAISSE` (`code: "caisse-p1"`, `solde_initial_tnd: "500.000"`, `gestion_session_requise: false`) et un compte `BANQUE` (`code: "BIAT-01"`, `banque_nom: "BIAT"`, `rib_iban: "08001000123456789012"`, `solde_initial_tnd: "10000.000"`)
- **Then** :
  - le `code` est normalisé en majuscules (`"CAISSE-P1"`, `"BIAT-01"`) ;
  - `solde_courant_tnd` est initialisé exactement à `solde_initial_tnd` (`"500.000"` et `"10000.000"`) ;
  - toute tentative de créer un second compte `"CAISSE-P1"` dans le `Tenant A` retourne `409 Conflict` (`ERR-TREAS-ACCOUNT-DUPLICATE`) ;
  - toute tentative d'activer `gestion_session_requise = true` sur un compte `BANQUE` retourne `400 Bad Request` (`ERR-TREAS-SESSION-CASH-ONLY`) ;
  - toute tentative de créer un compte `BANQUE` sans `banque_nom` ou `rib_iban` retourne `400 Bad Request` (`ERR-TREAS-BANK-FIELDS-REQUIRED`).

### AC-TREAS-02 : Solde courant strictement en lecture seule
- **Given** un compte `CAISSE-P1` existant
- **When** un client API envoie `PATCH /api/treasury/accounts/{id}` en incluant `solde_courant_tnd: "99999.000"`
- **Then** la modification directe du solde est rejetée (`400 Bad Request`) et `solde_courant_tnd` reste strictement inchangé en base.

---

## 2. Bloc B — Règlements Espèces, Sessions Conditionnelles & Plafond Espèces

### AC-PAY-01 : Règlement espèces sur une caisse SANS gestion de session (`gestion_session_requise = false`)
- **Given** une caisse `CAISSE-SIMPLE` avec `gestion_session_requise = false`, `solde_courant_tnd = "100.000"`
- **And** une facture `FAC-2026-00001` (`statut_facture = VALIDEE`, `reliquat_tnd = "450.000"`, `client_id = C1`, `client.encours_consomme_tnd = "450.000"`)
- **When** l'utilisateur enregistre `POST /api/payments` (`mode_reglement: "ESPECES"`, `compte_tresorerie_id: CAISSE-SIMPLE`, `montant_encaisse_tnd: "450.000"`, `allocations: [{ facture_id: FAC-1, montant_impute_tnd: "450.000" }]`) sans aucune session ouverte
- **Then** :
  - le règlement est créé (`201 Created`) avec numéro séquentiel `REG-2026-00001`, `statut = ENCAISSE`, `session_caisse_id = null` ;
  - `CAISSE-SIMPLE.solde_courant_tnd` passe à `"550.000"` avec une ligne immuable `tres_mouvement_compte` (`ENCAISSEMENT`, `ENTREE`, `450.000`, `solde_avant = 100.000`, `solde_apres = 550.000`) ;
  - `FAC-2026-00001` passe à `montant_regle_tnd = "450.000"`, `reliquat_tnd = "0.000"`, `statut_reglement = REGLEE_TOTALEMENT` et son échéancier passe à `REGLEE` ;
  - `ref_client.encours_consomme_tnd` passe à `"0.000"` ;
  - l'événement `commercial.payment.recorded` est publié sur `commercial.events`.

### AC-PAY-02 : Règlement espèces sur une caisse AVEC `gestion_session_requise = true` — rejet sans session ouverte
- **Given** une caisse `CAISSE-POS` configurée avec `gestion_session_requise = true` et aucune session `OUVERTE`
- **When** l'utilisateur tente `POST /api/payments` en mode `ESPECES` sur `CAISSE-POS`
- **Then** la requête est rejetée avec **`409 Conflict` (`ERR-CASH-NO-OPEN-SESSION`)**, aucun règlement ni mouvement de caisse n'est créé, et la facture reste inchangée.

### AC-PAY-03 : Contrôle du plafond espèces configurable (`ALERTE` vs `BLOCAGE`)
- **Given** `ref_parametre_general.PLAFOND_PAIEMENT_ESPECES_TND = "5000.000"`
- **When** `PLAFOND_PAIEMENT_ESPECES_MODE = "ALERTE"` et l'utilisateur enregistre un règlement espèces de `"5500.000"`
- **Then** le règlement est accepté (`201 Created`) avec `alerte_plafond_especes = true` et l'indicateur est propagé dans l'événement Kafka `commercial.payment.recorded`.
- **When** `PLAFOND_PAIEMENT_ESPECES_MODE = "BLOCAGE"` et l'utilisateur tente un règlement espèces de `"5500.000"`
- **Then** la requête est rejetée avec **`400 Bad Request` (`ERR-PAY-CASH-LIMIT-EXCEEDED`)**.

---

## 3. Bloc B — Retenue à la Source (RS) & Lettrage Multi-Factures

### AC-PAY-04 : Règlement avec Retenue à la Source (`990.000` encaissé + `10.000` RS = `1 000.000` lettré)
- **Given** une facture validée `FAC-2026-00010` (`net_a_payer_ttc = "1000.000"`, `reliquat_tnd = "1000.000"`, 1 tranche d'échéancier de `"1000.000"` au statut `EN_ATTENTE`)
- **And** un compte banque `BIAT-01` (`solde_courant_tnd = "2000.000"`)
- **When** l'utilisateur enregistre un règlement par `VIREMENT` (`reference_piece: "VIR-98765"`) avec :
  - `montant_encaisse_tnd: "990.000"`
  - `withholding_tax: { taux_rs_pct: "1.00", assiette_type: "TTC", montant_assiette_tnd: "1000.000" }`
  - `allocations: [{ facture_id: FAC-10, montant_impute_tnd: "1000.000" }]`
- **Then** :
  - `montant_rs_tnd = "10.000"` (calculé exactement en `BigInt`), `montant_total_tnd = "1000.000"`, `montant_lettre_tnd = "1000.000"`, `solde_non_lettre_tnd = "0.000"` ;
  - `BIAT-01.solde_courant_tnd` est crédité **uniquement du montant encaissé réel** (`"2990.000"`, mouvement `990.000`) ;
  - `FAC-2026-00010` passe à `montant_regle_tnd = "1000.000"`, `reliquat_tnd = "0.000"`, `statut_reglement = REGLEE_TOTALEMENT` et la tranche d'échéancier passe à `REGLEE` (aucun reliquat fictif de `10.000`) ;
  - `com_retenue_source` est créé au statut `statut_certificat = EN_ATTENTE` ;
  - un appel ultérieur `PATCH /api/payments/{id}/withholding-certificate` (`numero_certificat_rs: "CERT-RS-2026-44"`, `date_certificat_rs: "2026-06-20"`) passe `statut_certificat` à `RECU` et publie `commercial.payment.withholding_cert_received`.

### AC-PAY-05 : Lettrage multi-factures (`1:N`) et solde chronologique de l'échéancier
- **Given** deux factures validées du même client `C1` :
  - `FAC-1` (`reliquat_tnd = "600.000"`, 2 tranches : T1 `"300.000"` au `2026-06-01`, T2 `"300.000"` au `2026-07-01`)
  - `FAC-2` (`reliquat_tnd = "500.000"`, 1 tranche : T1 `"500.000"` au `2026-06-15`)
- **When** l'utilisateur enregistre un règlement unique de `"800.000"` imputé `"600.000"` sur `FAC-1` et `"200.000"` sur `FAC-2`
- **Then** :
  - `FAC-1` passe à `REGLEE_TOTALEMENT` (`reliquat_tnd = "0.000"`, tranches T1 et T2 au statut `REGLEE`) ;
  - `FAC-2` passe à `REGLEE_PARTIELLEMENT` (`montant_regle_tnd = "200.000"`, `reliquat_tnd = "300.000"`, tranche T1 `montant_regle_tnd = "200.000"`, statut `REGLEE_PARTIELLEMENT`) ;
  - `com_reglement.solde_non_lettre_tnd = "0.000"`.

### AC-PAY-06 : Paiement partiel (`N:1`), avance non lettrée imputée ultérieurement et délettrage
- **Given** une facture validée `FAC-3` (`reliquat_tnd = "1000.000"`) du client `C1`
- **When** un 1er règlement `REG-1` de `"400.000"` est enregistré sans allocation (`allocations: []`)
- **Then** `REG-1` est créé avec `montant_lettre_tnd = "0.000"` et `solde_non_lettre_tnd = "400.000"` (avance client), et `FAC-3` reste `NON_REGLEE`.
- **When** l'utilisateur impute l'avance via `POST /api/payments/{REG-1}/allocations` (`montant_impute_tnd: "400.000"` sur `FAC-3`), puis enregistre un 2e règlement `REG-2` de `"600.000"` imputé sur `FAC-3`
- **Then** `FAC-3` atteint `montant_regle_tnd = "1000.000"`, `reliquat_tnd = "0.000"`, `statut_reglement = REGLEE_TOTALEMENT` et `REG-1.solde_non_lettre_tnd = "0.000"`.
- **When** l'utilisateur délettre la ligne d'allocation de `REG-2` via `DELETE /api/payments/{REG-2}/allocations/{allocId}` avec `motif: "Erreur d'imputation facture"`
- **Then** la ligne passe à `statut = ANNULE`, `FAC-3` revient à `montant_regle_tnd = "400.000"`, `reliquat_tnd = "600.000"`, `statut_reglement = REGLEE_PARTIELLEMENT`, `REG-2.solde_non_lettre_tnd` revient à `"600.000"`, et `commercial.payment.deallocated` est publié.

### AC-PAY-07 : Invariant d'immuabilité facture (`cancel-validation` bloqué) et rejet des factures non éligibles
- **Given** une facture `FAC-VALID` ayant `montant_regle_tnd = "200.000"` (lettrage actif) et une facture brouillon `FAC-DRAFT` (`statut_facture = EN_COURS`)
- **When** un utilisateur tente `POST /api/sales/invoices/{FAC-VALID}/cancel-validation`
- **Then** l'opération est rejetée avec **`409 Conflict` (`ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE`)**.
- **When** un utilisateur tente de lettrer un règlement sur `FAC-DRAFT` ou pour un montant supérieur au reliquat d'une facture validée
- **Then** la requête est rejetée avec **`400 Bad Request`** (`ERR-PAY-INVOICE-NOT-ELIGIBLE` ou `ERR-PAY-ALLOCATION-EXCEEDS-INVOICE`).

### AC-PAY-08 : Génération du Reçu de Règlement PDF (`GET /api/payments/:id/receipt-pdf`)
- **Given** un règlement `REG-2026-00001` validé avec RS et 2 factures lettrées
- **When** l'utilisateur appelle `GET /api/payments/{id}/receipt-pdf?lang=fr` (puis `?lang=ar`)
- **Then** la réponse retourne `200 OK` (`Content-Type: application/pdf`) contenant le numéro `REG-2026-00001`, le montant encaissé, la RS, les références pièce, le tableau des factures lettrées et le montant en toutes lettres produit par `@repo/fiscal-tn`.

---

## 4. Bloc C — Portefeuille Chèques/Traites, Bordereaux, Encaissement & Impayés Paramétrables

### AC-REM-01 : Bordereau de Chèques — `EN_PORTEFEUILLE` → `REMIS_EN_BANQUE` → `ENCAISSE` & PDF Guichet
- **Given** le paramètre `ENCOURS_LIBERATION_CHEQUE_TRAITE = "A_L_ENCAISSEMENT"`, une facture `FAC-20` (`reliquat_tnd = "1500.000"`), `client.encours_consomme_tnd = "1500.000"` et un compte banque actif `BIAT-01` (`banque_nom = "BIAT"`, `rib_iban = "08001000123456789012"`, `solde_courant_tnd = "5000.000"`)
- **When** l'utilisateur enregistre un règlement par `CHEQUE` (`reference_piece: "CHQ-10045"`, `banque_emettrice: "STB"`, `montant_encaisse_tnd: "1500.000"`, lettré sur `FAC-20`)
- **Then** :
  - le règlement est au statut **`EN_PORTEFEUILLE`**, `compte_tresorerie_id = null`, `BIAT-01.solde_courant_tnd` reste `"5000.000"`, et `client.encours_consomme_tnd` reste `"1500.000"` ;
  - `FAC-20` affiche `montant_regle_tnd = "1500.000"`, `reliquat_tnd = "0.000"`, `statut_reglement = REGLEE_TOTALEMENT`.
- **When** l'utilisateur crée un bordereau `type_bordereau: "CHEQUE"` sur `BIAT-01` incluant `CHQ-10045` et appelle `POST /api/treasury/remittances/{remittanceId}/submit`
- **Then** :
  - le bordereau obtient le numéro séquentiel `BOR-2026-00001` (`statut = REMIS`, `nb_pieces = 1`, `montant_total_tnd = "1500.000"`), `CHQ-10045` passe à **`REMIS_EN_BANQUE`** avec `compte_tresorerie_id = BIAT-01`, et `tres_bordereau_remise_ligne` contient une ligne `statut_ligne = EN_ATTENTE` ;
  - `GET /api/treasury/remittances/{remittanceId}/pdf?lang=fr` (et `?lang=ar`) retourne `200 OK` (`application/pdf`) incluant en-tête société (MF, adresse), `BIAT` / `RIB`, `BOR-2026-00001`, tableau des pièces (`CHQ-10045`, `STB`, client, montant), montant total en chiffres et en toutes lettres (`@repo/fiscal-tn`), et cadre Cachet & Visa Banque / Signature Remettant.
- **When** l'utilisateur appelle `POST /api/payments/{paymentId}/clear` (`date_encaissement: "2026-06-22"`)
- **Then** :
  - `CHQ-10045` passe à **`ENCAISSE`**, la ligne du bordereau passe à `statut_ligne = ENCAISSE` ;
  - `BIAT-01.solde_courant_tnd` passe à `"6500.000"` (mouvement `REMISE_BANQUE`, `ENTREE`, `"1500.000"`) ;
  - `client.encours_consomme_tnd` est décrémenté à `"0.000"` (`encours_libere_tnd = "1500.000"`) ;
  - le bordereau `BOR-2026-00001` bascule automatiquement à **`CLOTURE`** ;
  - les événements `commercial.payment.cleared` et `commercial.remittance.closed` sont publiés.

### AC-REM-02 : Bordereau de Traites (`EFFET_ENCAISSEMENT` / `EFFET_ESCOMPTE`), Encaissement Groupé avec Frais & Retour en Brouillon
- **Given** deux traites `EFFET_TRAITE` au statut `EN_PORTEFEUILLE` (`TR-01` de `"1000.000"` et `TR-02` de `"2000.000"`) et un compte banque `BIAT-01` (`solde_courant_tnd = "10000.000"`)
- **When** l'utilisateur crée un bordereau `type_bordereau: "EFFET_ESCOMPTE"` sur `BIAT-01` contenant `[TR-01, TR-02]`, le soumet (`POST /submit` → `REMIS`), puis appelle `POST /api/treasury/remittances/{id}/revert-to-draft` avant tout sort bancaire
- **Then** le bordereau revient à **`BROUILLON`** (en conservant son numéro `BOR-*`), `TR-01` et `TR-02` reviennent à **`EN_PORTEFEUILLE`**, et `commercial.remittance.reverted` est publié.
- **When** l'utilisateur re-soumet le bordereau (`REMIS`) et appelle l'encaissement groupé `POST /api/treasury/remittances/{id}/clear-batch` (`payment_ids: [TR-01]`, `date_encaissement: "2026-06-28"`, `frais_bancaires_tnd: "15.000"`)
- **Then** :
  - `TR-01` passe à `ENCAISSE`, `BIAT-01` reçoit un mouvement `ENTREE` (`REMISE_BANQUE`, `"1000.000"`) et un mouvement `SORTIE` distinct (`FRAIS_BANCAIRES`, `"15.000"`) → `solde_courant_tnd = "10985.000"` ;
  - le bordereau reste `REMIS` (`TR-02` encore `EN_ATTENTE`) ;
  - toute tentative ultérieure d'appeler `POST /revert-to-draft` est rejetée avec **`409 Conflict` (`ERR-REM-CANNOT-REVERT-HAS-OUTCOME`)** ;
  - un 2ᵉ appel `clear-batch` (sans `payment_ids`) encaisse `TR-02` (`BIAT-01` passe à `"12985.000"`) et clôture automatiquement le bordereau (`CLOTURE`).

### AC-REM-03 : Homogénéité Stricte d'un Bordereau & Restriction Escompte
- **Given** un règlement `CHEQUE` et un règlement `EFFET_TRAITE` tous deux `EN_PORTEFEUILLE`
- **When** l'utilisateur tente de créer un bordereau `type_bordereau: "CHEQUE"` contenant les deux pièces (mélange Chèque + Traite)
- **Then** la requête est rejetée avec **`400 Bad Request` (`ERR-REM-TYPE-MISMATCH`)**.
- **When** l'utilisateur tente de créer un bordereau `type_bordereau: "EFFET_ESCOMPTE"` contenant un `CHEQUE`
- **Then** la requête est rejetée avec **`400 Bad Request` (`ERR-REM-ESCOMPTE-TRAITE-ONLY`)**.

### AC-IMP-01 : Déclaration d'Impayé en Mode `SUIVI_PIECE` — Factures Intactes & Créance Portée par la Pièce
- **Given** `POLITIQUE_TRAITEMENT_IMPAYE = "SUIVI_PIECE"` et `ENCOURS_LIBERATION_CHEQUE_TRAITE = "A_LA_RECEPTION"`
- **And** une facture `FAC-30` de `"1000.000"` soldée par un chèque `CHQ-300` avec RS `1.00 %` (`montant_encaisse_tnd = "990.000"`, `montant_rs_tnd = "10.000"`, `montant_total_tnd = "1000.000"`, `com_retenue_source.statut_certificat = EN_ATTENTE`, `client.encours_consomme_tnd = "0.000"`), remis sur un bordereau `REMIS` sur `BIAT-01` (`solde_courant_tnd = "5000.000"`)
- **When** l'utilisateur déclare l'impayé via `POST /api/payments/{CHQ-300}/bounce` (`date_rejet: "2026-06-25"`, `motif_rejet: "Provision insuffisante"`, `frais_rejet_tnd: "25.000"`)
- **Then**, dans une seule transaction ACID :
  - `CHQ-300` passe à **`IMPAYE`**, `politique_impaye_appliquee = "SUIVI_PIECE"`, `nb_rejets = 1`, et **`reliquat_impaye_tnd = "990.000"`** (strictement le net encaissé, jamais `"1000.000"`) ;
  - `FAC-30` et son échéancier restent **strictement intacts** (`statut_reglement = REGLEE_TOTALEMENT`, `reliquat_tnd = "0.000"`) et la ligne `com_reglement_lettrage` reste `ACTIF` ;
  - `com_retenue_source` reste rattachée à `CHQ-300` au statut `EN_ATTENTE` (et exclue des états fiscaux de RS déductible tant que non `RECU`) ;
  - `ref_client.encours_consomme_tnd` est ré-incrémenté à `"990.000"` ;
  - `BIAT-01.solde_courant_tnd` est débité des seuls frais de rejet (`"4975.000"`, mouvement `REJET_IMPAYE`, `SORTIE`, `"25.000"`), sans aucun crédit ;
  - `commercial.payment.bounced` est publié avec `politique_impaye_appliquee: "SUIVI_PIECE"`, `reliquat_impaye_tnd: "990.000"`, `nb_rejets: 1`, `rs_action: "KEPT_ACTIVE"`, `reopened_invoices: []`.

### AC-IMP-02 : Régularisation Partielle puis Totale d'une Pièce Impayée (`SUIVI_PIECE`) jusqu'à `REGULARISE`
- **Given** la pièce impayée `CHQ-300` de `AC-IMP-01` (`statut = IMPAYE`, `politique_impaye_appliquee = SUIVI_PIECE`, `reliquat_impaye_tnd = "990.000"`, `client.encours_consomme_tnd = "990.000"`)
- **When** le client verse d'abord `"400.000"` en `ESPECES` imputé via `regularizations: [{ reglement_impaye_id: CHQ-300, montant_impute_tnd: "400.000" }]`
- **Then** :
  - une ligne `com_reglement_regularisation` (`ACTIF`, `"400.000"`) est créée ;
  - `CHQ-300.reliquat_impaye_tnd` passe à `"590.000"` et son statut reste **`IMPAYE`** ;
  - `client.encours_consomme_tnd` passe à `"590.000"` ;
  - `commercial.payment.regularized` est publié avec `bounced_payment_new_status: "IMPAYE"`.
- **When** le client règle le solde `"590.000"` par `VIREMENT` imputé sur `CHQ-300`
- **Then** :
  - `CHQ-300.reliquat_impaye_tnd` atteint **`"0.000"`** et `CHQ-300.statut` bascule automatiquement à **`REGULARISE`** ;
  - `client.encours_consomme_tnd` revient à `"0.000"` ;
  - `commercial.payment.regularized` est publié avec `bounced_payment_new_status: "REGULARISE"`.

### AC-IMP-03 : Garde-Fou Anti-Double RS (`ERR-REG-RS-FORBIDDEN-ON-BOUNCED`) & Annulation Manuelle RS Contentieux
- **Given** la pièce impayée `CHQ-300` (`SUIVI_PIECE`, `reliquat_impaye_tnd = "990.000"`, `com_retenue_source.statut_certificat = EN_ATTENTE`)
- **When** un utilisateur tente d'enregistrer un règlement de régularisation imputé sur `CHQ-300` en renseignant un bloc `withholding_tax` (`montant_rs_tnd > 0.000`)
- **Then** la requête est rejetée avec **`400 Bad Request` (`ERR-REG-RS-FORBIDDEN-ON-BOUNCED`)** (idem si un règlement mixte facture + impayé tente de faire porter de la RS sur la part impayée).
- **When** un utilisateur disposant de `withholding_tax:cancel` annule la RS en attente en cas d'impayé définitif via `POST /api/payments/{CHQ-300}/withholding-tax/cancel` (`motif: "Client en contentieux judiciaire"`)
- **Then** `com_retenue_source.statut_certificat` passe à **`ANNULE`** (exclue des états fiscaux RS) et `commercial.payment.withholding_cancelled` est publié.

### AC-IMP-04 : Représentation en Banque (`IMPAYE → REMIS_EN_BANQUE → ENCAISSE`) & 2ᵉ Rejet sans Écraser le 1ᵉʳ Bordereau
- **Given** une pièce `CHQ-400` (`"1200.000"`) remise sur `BOR-2026-00010` puis rejetée (`IMPAYE`, `SUIVI_PIECE`, `reliquat_impaye_tnd = "1200.000"`, `nb_rejets = 1`, `BOR-2026-00010` au statut `CLOTURE` avec ligne `statut_ligne = IMPAYE`)
- **When** l'utilisateur inclut `CHQ-400` dans un 2ᵉ bordereau `BOR-2026-00011` et le valide (`POST /submit`)
- **Then** `CHQ-400` passe à **`REMIS_EN_BANQUE`**, la nouvelle ligne dans `tres_bordereau_remise_ligne` porte `est_representation = true` / `statut_ligne = EN_ATTENTE`, la ligne historique de `BOR-2026-00010` reste **strictement intacte (`IMPAYE`)**, et `commercial.payment.represented` est publié.
- **When** `CHQ-400` subit un 2ᵉ rejet (`POST /bounce`) sur `BOR-2026-00011`
- **Then** `CHQ-400` revient à `IMPAYE` avec **`nb_rejets = 2`**, `reliquat_impaye_tnd = "1200.000"`, et les deux bordereaux `BOR-2026-00010` et `BOR-2026-00011` conservent chacun leur propre trace historique `IMPAYE`.
- **When** `CHQ-400` est représenté une nouvelle fois sur `BOR-2026-00012` puis encaissé (`POST /clear`, `date_encaissement: "2026-07-05"`)
- **Then** `CHQ-400` passe à **`ENCAISSE`**, `reliquat_impaye_tnd` est remis à **`"0.000"`**, `BIAT-01` est crédité de `"1200.000"`, et `client.encours_consomme_tnd` est libéré de `"1200.000"`.
- **And** si une pièce `IMPAYE` a déjà subi une régularisation partielle (`reliquat_impaye_tnd < montant_encaisse_tnd`), toute tentative d'inclusion dans un bordereau est rejetée avec **`409 Conflict` (`ERR-PAY-REPRESENTATION-NOT-ELIGIBLE`)**.

### AC-IMP-05 : Déclaration d'Impayé en Mode `REOUVERTURE_FACTURE` — RS `EN_ATTENTE` Annulée vs RS `RECU` Conservée
- **Given** `POLITIQUE_TRAITEMENT_IMPAYE = "REOUVERTURE_FACTURE"` et `ENCOURS_LIBERATION_CHEQUE_TRAITE = "A_LA_RECEPTION"`
- **Sous-cas A (RS `EN_ATTENTE`) :**
  - **Given** une facture `FAC-41` (`"1000.000"`) soldée par `CHQ-41` (`montant_encaisse_tnd = "990.000"`, `montant_rs_tnd = "10.000"`, `statut_certificat = EN_ATTENTE`)
  - **When** `POST /api/payments/{CHQ-41}/bounce` est appelé
  - **Then** `CHQ-41` passe à `IMPAYE` (`politique_impaye_appliquee = REOUVERTURE_FACTURE`, `reliquat_impaye_tnd = "0.000"`), `com_retenue_source` passe automatiquement à **`ANNULE`**, `com_reglement_lettrage` passe à `ANNULE`, `FAC-41` est ré-ouverte pour le **montant total** (`reliquat_tnd = "1000.000"`, `statut_reglement = NON_REGLEE`), l'échéancier revient à `EN_ATTENTE`, et `client.encours_consomme_tnd` est ré-incrémenté de `"1000.000"`.
- **Sous-cas B (RS déjà `RECU`) :**
  - **Given** une facture `FAC-42` (`"1000.000"`) soldée par `CHQ-42` (`montant_encaisse_tnd = "990.000"`, `montant_rs_tnd = "10.000"`, `statut_certificat = RECU`, `numero_certificat_rs = "CERT-42"`)
  - **When** `POST /api/payments/{CHQ-42}/bounce` est appelé
  - **Then** `com_retenue_source` reste **`RECU` (active)**, `FAC-42` est ré-ouverte **uniquement pour la part nette rejetée** (`montant_regle_tnd = "10.000"`, `reliquat_tnd = "990.000"`, `statut_reglement = REGLEE_PARTIELLEMENT`), `CHQ-42.reliquat_impaye_tnd = "0.000"`, et `client.encours_consomme_tnd` est ré-incrémenté de `"990.000"`.

### AC-IMP-06 : Snapshot `politique_impaye_appliquee`, Invariant de Créance Ouverte & Isolation `tenant_id`
- **Given** un client `C1` ayant :
  - une pièce `CHQ-A` (`"800.000"`) rejetée alors que `POLITIQUE_TRAITEMENT_IMPAYE = "SUIVI_PIECE"` (`reliquat_impaye_tnd = "800.000"`, facture associée soldée `reliquat_tnd = "0.000"`) ;
  - une facture ouverte `FAC-B` (`reliquat_tnd = "500.000"`).
- **When** l'administrateur bascule `POLITIQUE_TRAITEMENT_IMPAYE` à `"REOUVERTURE_FACTURE"` puis rejette une nouvelle pièce `CHQ-C` (`"300.000"`, liée à `FAC-C`)
- **Then** :
  - `CHQ-A` conserve **`politique_impaye_appliquee = "SUIVI_PIECE"`** et `reliquat_impaye_tnd = "800.000"` (reste représentable et régularisable) ;
  - `CHQ-C` fige **`politique_impaye_appliquee = "REOUVERTURE_FACTURE"`**, `reliquat_impaye_tnd = "0.000"`, et ré-ouvre `FAC-C` (`reliquat_tnd = "300.000"`) ;
  - `GET /api/payments/customers/{C1}/unpaid-invoices` retourne exactement l'invariant unique sans double comptage :
    `total_open_receivable_tnd = SUM(factures.reliquat_tnd [500.000 + 300.000]) + SUM(bounced_payments.reliquat_impaye_tnd [800.000]) = "1600.000"`.
  - toute tentative d'un `Tenant B` d'accéder à `clear-batch`, `revert-to-draft`, `regularizations` ou `withholding-tax/cancel` sur une ressource du `Tenant A` retourne `404 Not Found`.

---

## 5. Bloc D — Sessions de Caisse Optionnelles & Clôture Z (`tres_session_caisse`)

### AC-CASH-01 : Unicité de la session ouverte par caisse
- **Given** une caisse `CAISSE-POS` avec `gestion_session_requise = true` ayant déjà une session `S1` au statut `OUVERTE`
- **When** un utilisateur tente `POST /api/treasury/sessions/open` sur `CAISSE-POS`
- **Then** la requête est rejetée avec **`409 Conflict` (`ERR-CASH-SESSION-ALREADY-OPEN`)** (double garde-fou applicatif + index unique partiel PostgreSQL `WHERE statut = 'OUVERTE'`).

### AC-CASH-02 : Cycle complet Session de Caisse — Ouverture, Encaissements, Appoint/Retrait, Clôture Z avec écart & Rapport Z PDF
- **Given** une caisse `CAISSE-POS` (`gestion_session_requise = true`, `solde_courant_tnd = "200.000"`)
- **When** le caissier ouvre une session (`fond_caisse_ouverture_tnd: "200.000"`), encaisse un règlement espèces de `"350.000"`, saisit un `APPOINT_ENTREE` de `"50.000"` (`motif: "Monnaie appoint"`) puis un `RETRAIT_TRANSFERT` de `"100.000"` (`motif: "Dépôt coffre"`)
- **Then** la session affiche `total_entrees_tnd = "400.000"`, `total_sorties_tnd = "100.000"`, `solde_theorique_tnd = "500.000"`.
- **When** le caissier tente la Clôture Z avec `solde_reel_compte_tnd: "495.000"` sans `justification_ecart`
- **Then** la requête est rejetée avec **`400 Bad Request` (`ERR-CASH-VARIANCE-JUSTIFICATION-REQUIRED`)**.
- **When** le caissier valide la Clôture Z avec `solde_reel_compte_tnd: "495.000"` et `justification_ecart: "Erreur de rendu monnaie client"`
- **Then** :
  - `ecart_tnd = "-5.000"`, `statut = CLOTUREE` ;
  - une écriture immuable `ECART_CAISSE` (`SORTIE`, `"5.000"`) est enregistrée et `CAISSE-POS.solde_courant_tnd` passe à `"495.000"` ;
  - toute tentative ultérieure d'ajouter un mouvement sur cette session retourne `409 Conflict` (`ERR-CASH-SESSION-CLOSED`) ;
  - `GET /api/treasury/sessions/{id}/z-report-pdf` retourne un PDF valide (`200 OK`) mentionnant fond de caisse, entrées, sorties, solde théorique `500.000`, solde réel `495.000`, écart `-5.000` et justification ;
  - l'événement `commercial.cash_session.closed` est publié sur `commercial.events`.

---

## 6. Sécurité, Isolation Multi-Tenant & Conformité UI/i18n

### AC-SEC-01 : Isolation Cross-Tenant stricte sur tous les endpoints Trésorerie & Paiements
- **Given** un `Tenant A` et un `Tenant B` disposant chacun de comptes de trésorerie, factures, règlements, bordereaux et sessions de caisse
- **When** un utilisateur authentifié du `Tenant A` tente de :
  - lire (`GET`), modifier (`PATCH`), supprimer (`DELETE`), encaisser (`POST /clear` ou `/clear-batch`), déclarer impayé (`POST /bounce`), retourner en brouillon (`POST /revert-to-draft`), régulariser (`POST /regularizations`), annuler RS (`POST /withholding-tax/cancel`), annuler (`POST /cancel`) ou télécharger le PDF d'une ressource du `Tenant B` ;
  - créer un règlement dans `Tenant A` en référençant un `client_id`, un `compte_tresorerie_id` ou une `facture_id` du `Tenant B` ;
  - inclure un règlement du `Tenant B` dans un bordereau du `Tenant A` ;
  - envoyer `tenant_id: <Tenant B>` dans le body JSON ;
- **Then** toutes les lectures/mutations cross-tenant retournent `404 Not Found` (ou `403 Forbidden`), aucune donnée du `Tenant B` ne fuit dans les listes, et `tenant_id` du body est systématiquement ignoré au profit du header interne `x-tenant-id`.

### AC-UI-01 : Ergonomie, RTL/LTR, Dark/Light & Astérisques `<Label required />`
- **Given** l'interface `apps/erp-web` en mode **FR (LTR)**, **AR (RTL)**, **Clair** et **Sombre**
- **When** l'utilisateur ouvre le Workspace Règlement (`/treasury/payments/new`), l'écran Portefeuille & Bordereaux (`/treasury/portfolio`), la modale Déclarer Impayé, le tiroir Compte de Trésorerie et l'assistant Clôture Z
- **Then** :
  - chaque champ obligatoire (statique ou conditionnel : `reference_piece` si non-espèces, `banque_emettrice` si chèque/traite, `date_echeance_piece` si traite, `banque_nom`/`rib_iban` si compte `BANQUE`, `date_rejet`/`motif_rejet` dans la modale Impayé, `date_encaissement` dans l'encaissement unitaire/groupé, `justification_ecart` si `ecart_tnd !== 0.000`) affiche dynamiquement `*` via `<Label required />` et expose `aria-required="true"` ;
  - aucun `*` n'est présent en dur dans les fichiers de traduction FR/AR et la légende `* Champs obligatoires` / `* حقول إلزامية` est affichée ;
  - tous les montants TND (3 décimales), N° `REG-*`, `BOR-*`, `FAC-*`, RIB et N° de chèques sont isolés en `dir="ltr" className="tabular-nums"` même en Arabe RTL ;
  - dans la modale Déclarer Impayé, un bandeau dynamique FR/AR décrit l'impact exact selon `POLITIQUE_TRAITEMENT_IMPAYE` et le statut RS ;
  - dans le Workspace Règlement, la section « Pièces impayées à régulariser » apparaît automatiquement dès que le client a `reliquat_impaye_tnd > 0.000` et verrouille la RS à `0.000 TND` sur la part impayée ;
  - le bouton « Encaisser » sur une facture `VALIDEE` (`reliquat_tnd > 0`) pré-remplit client, facture et RS automatique, et le bouton « Répartition automatique FIFO » ventile le montant sur les factures les plus anciennes en 1 clic.
