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

## 4. Bloc C — Portefeuille Chèques/Traites, Bordereaux & Impayés

### AC-REM-01 : Cycle complet Chèque — `EN_PORTEFEUILLE` → Bordereau `REMIS_EN_BANQUE` → `ENCAISSE`
- **Given** le paramètre `ENCOURS_LIBERATION_CHEQUE_TRAITE = "A_L_ENCAISSEMENT"`, une facture `FAC-20` (`reliquat_tnd = "1500.000"`), `client.encours_consomme_tnd = "1500.000"` et un compte banque `BIAT-01` (`solde_courant_tnd = "5000.000"`)
- **When** l'utilisateur enregistre un règlement par `CHEQUE` (`reference_piece: "CHQ-10045"`, `banque_emettrice: "STB"`, `montant_encaisse_tnd: "1500.000"`, lettré sur `FAC-20`)
- **Then** :
  - le règlement est au statut **`EN_PORTEFEUILLE`**, `compte_tresorerie_id = null`, `BIAT-01.solde_courant_tnd` reste `"5000.000"`, et `client.encours_consomme_tnd` reste `"1500.000"` (politique `A_L_ENCAISSEMENT`) ;
  - `FAC-20` affiche `montant_regle_tnd = "1500.000"`, `reliquat_tnd = "0.000"`, `statut_reglement = REGLEE_TOTALEMENT`.
- **When** l'utilisateur crée un bordereau `CHEQUE` sur `BIAT-01` incluant `CHQ-10045` et appelle `POST /api/treasury/remittances/{remittanceId}/submit`
- **Then** le bordereau obtient le numéro `BOR-2026-00001` (`statut = REMIS`), `CHQ-10045` passe à **`REMIS_EN_BANQUE`** avec `compte_tresorerie_id = BIAT-01`, et `GET /api/treasury/remittances/{remittanceId}/pdf` retourne un PDF valide (`200 OK`).
- **When** l'utilisateur appelle `POST /api/payments/{paymentId}/clear`
- **Then** :
  - `CHQ-10045` passe à **`ENCAISSE`** ;
  - `BIAT-01.solde_courant_tnd` passe à `"6500.000"` (mouvement `REMISE_BANQUE`, `ENTREE`, `1500.000`) ;
  - `client.encours_consomme_tnd` est décrémenté à `"0.000"` (`encours_libere_tnd = "1500.000"`) ;
  - le bordereau `BOR-2026-00001` bascule automatiquement à **`CLOTURE`** ;
  - les événements `commercial.payment.cleared` et `commercial.remittance.closed` sont publiés.

### AC-REM-02 : Déclaration d'Impayé (`POST /api/payments/:id/bounce`) — réouverture atomique Facture, Échéancier & Encours
- **Given** le paramètre `ENCOURS_LIBERATION_CHEQUE_TRAITE = "A_LA_RECEPTION"`
- **And** une facture `FAC-21` (`net_a_payer_ttc = "2000.000"`, 2 tranches de `"1000.000"`), `client.encours_consomme_tnd` initialement `"2000.000"`
- **And** un chèque `CHQ-999` de `"2000.000"` lettré sur `FAC-21` (qui a donc soldé `FAC-21` et libéré `client.encours_consomme_tnd` à `"0.000"`), remis sur un bordereau `REMIS` sur `BIAT-01` (`solde_courant_tnd = "5000.000"`)
- **When** l'utilisateur déclare l'impayé via `POST /api/payments/{paymentId}/bounce` (`motif_rejet: "Provision insuffisante"`, `date_rejet: "2026-06-25"`, `frais_rejet_tnd: "25.000"`)
- **Then**, dans une seule transaction atomique :
  - `CHQ-999` passe au statut **`IMPAYE`** ;
  - la ligne `com_reglement_lettrage` passe à `statut = ANNULE` ;
  - `FAC-21` est **ré-ouverte exactement** : `montant_regle_tnd = "0.000"`, `reliquat_tnd = "2000.000"`, `statut_reglement = NON_REGLEE` ;
  - les 2 tranches de `com_echeancier_paiement` reviennent à `montant_regle_tnd = "0.000"`, `statut = EN_ATTENTE` ;
  - `ref_client.encours_consomme_tnd` est **ré-incrémenté** à `"2000.000"` (`encours_libere_tnd = "0.000"`) ;
  - `BIAT-01.solde_courant_tnd` est débité des frais de rejet (`"4975.000"`, mouvement `REJET_IMPAYE`, `SORTIE`, `25.000`) ;
  - l'événement **`commercial.payment.bounced`** est publié sur `commercial.events` avec `reopened_invoices: [{ invoice_id: FAC-21, new_reliquat_tnd: "2000.000" }]`.

### AC-REM-03 : Homogénéité d'un bordereau de remise
- **Given** un règlement `CHEQUE` et un règlement `EFFET_TRAITE` tous deux `EN_PORTEFEUILLE`
- **When** l'utilisateur tente de créer un bordereau `type_bordereau: "CHEQUE"` contenant la traite
- **Then** la requête est rejetée avec **`400 Bad Request` (`ERR-REM-TYPE-MISMATCH`)**.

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
  - lire (`GET`), modifier (`PATCH`), encaisser (`POST /clear`), déclarer impayé (`POST /bounce`), annuler (`POST /cancel`) ou télécharger le PDF d'une ressource du `Tenant B` ;
  - créer un règlement dans `Tenant A` en référençant un `client_id`, un `compte_tresorerie_id` ou une `facture_id` du `Tenant B` ;
  - inclure un règlement du `Tenant B` dans un bordereau du `Tenant A` ;
  - envoyer `tenant_id: <Tenant B>` dans le body JSON ;
- **Then** toutes les lectures/mutations cross-tenant retournent `404 Not Found` (ou `403 Forbidden`), aucune donnée du `Tenant B` ne fuit dans les listes, et `tenant_id` du body est systématiquement ignoré au profit du header interne `x-tenant-id`.

### AC-UI-01 : Ergonomie, RTL/LTR, Dark/Light & Astérisques `<Label required />`
- **Given** l'interface `apps/erp-web` en mode **FR (LTR)**, **AR (RTL)**, **Clair** et **Sombre**
- **When** l'utilisateur ouvre le Workspace Règlement (`/treasury/payments/new`), la modale Déclarer Impayé, le tiroir Compte de Trésorerie et l'assistant Clôture Z
- **Then** :
  - chaque champ obligatoire (statique ou conditionnel : `reference_piece` si non-espèces, `banque_emettrice` si chèque/traite, `date_echeance_piece` si traite, `banque_nom`/`rib_iban` si compte `BANQUE`, `justification_ecart` si `ecart_tnd !== 0.000`) affiche dynamiquement `*` via `<Label required />` et expose `aria-required="true"` ;
  - aucun `*` n'est présent en dur dans les fichiers de traduction FR/AR et la légende `* Champs obligatoires` / `* حقول إلزامية` est affichée ;
  - tous les montants TND (3 décimales), N° `REG-*`, `BOR-*`, `FAC-*`, RIB et N° de chèques sont isolés en `dir="ltr" className="tabular-nums"` même en Arabe RTL ;
  - le bouton « Encaisser » sur une facture `VALIDEE` (`reliquat_tnd > 0`) pré-remplit client, facture et RS automatique, et le bouton « Répartition automatique FIFO » ventile le montant sur les factures les plus anciennes en 1 clic.
