# Spécification Fonctionnelle & Technique — 04 : Trésorerie & Encaissements (`04-payments-collections`)

- **Phase :** Phase 1 (MVP — Itération 7A)
- **Services impactés :** `apps/api-gateway`, `apps/auth-service` (catalogue `Permission` module `TREASURY`), `apps/commercial-service` (`commercial_db`), `apps/audit-service` (`audit_db`), `apps/erp-web`, `packages/fiscal-tn` (`@repo/fiscal-tn`), `packages/events` (`@repo/events`)
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml), [test-vectors-fiscal.json](../../../04-contracts/test-vectors-fiscal.json)
- **Références architecture & métier :** [multi-tenant-isolation.md](../../../01-architecture/multi-tenant-isolation.md), [auth-security.md](../../../01-architecture/auth-security.md), [ui-i18n-theming.md](../../../01-architecture/ui-i18n-theming.md), [design-system.md](../../../01-architecture/design-system.md), [tn-tax-engine.md](../../../02-domain-rules/tn-tax-engine.md), [02-referentials/spec.md](../02-referentials/spec.md), [03-sales-flow/spec.md](../03-sales-flow/spec.md), [glossary-tn.md](../../../00-constitution/glossary-tn.md)

---

## 1. Objectif & Architecture Modulaire Backend

Fournir la tranche verticale **Trésorerie & Encaissements** multi-tenant adaptée aux PME tunisiennes, couvrant :
- **Bloc A :** Comptes de Trésorerie (`CAISSE` / `BANQUE`) et journal immuable des mouvements ;
- **Bloc B :** Règlements Clients, Retenue à la Source (RS) tunisienne, Lettrage multi-factures (`1:N`, `N:1`, avances/acomptes, délettrage) et Reçu de règlement PDF ;
- **Bloc C :** Portefeuille Chèques & Traites, Bordereaux de remise en banque (avec PDF guichet) et Gestion atomique des Impayés / Rejets ;
- **Bloc D :** Sessions de Caisse optionnelles (ouverture unique, appoint/retrait, Clôture Z, écarts et Rapport Z PDF).

Cette spécification se branche **strictement sur le schéma Prisma réel** de `apps/commercial-service/prisma/schema.prisma` (`com_facture`, `com_echeancier_paiement`, `ref_client`, `ref_modalite_paiement`, `ref_parametre_general`, `ref_motif_action`, `com_sequence_document`) et sur le moteur pur **`@repo/fiscal-tn`**.

Conformément à la règle [01-stack-conventions.md](../../../../.agent/rules/01-stack-conventions.md), `apps/commercial-service` implémente strictement **4 nouveaux modules métier** dans `src/modules/<module>/`, chacun découpé en **5 fichiers aux responsabilités inviolables** (`<module>.schema.ts`, `<module>.route.ts`, `<module>.controller.ts`, `<module>.service.ts`, `<module>.repository.ts`) :

| # | Module (`apps/commercial-service/src/modules/`) | Tables `commercial_db` | Responsabilité principale |
| :-: | :--- | :--- | :--- |
| 1 | `treasury-accounts` | `ref_compte_tresorerie`, `tres_mouvement_compte` | Gestion des comptes `CAISSE` et `BANQUE`, journal immuable des mouvements, consultation des soldes |
| 2 | `payments` | `com_reglement`, `com_reglement_lettrage`, `com_retenue_source`, `com_sequence_document` | Enregistrement des règlements, RS & certificats, lettrage/délettrage `N:M`, avances, encaissement/impayé, reçu PDF |
| 3 | `treasury-remittances` | `tres_bordereau_remise`, `tres_bordereau_ligne`, `com_sequence_document` | Vue portefeuille chèques/traites, création et soumission des bordereaux de remise en banque, PDF bordereau |
| 4 | `treasury-sessions` | `tres_session_caisse`, `tres_mouvement_compte` | Ouverture/clôture Z des sessions de caisse optionnelles, appoint/retrait, calcul des écarts, Rapport Z PDF |

---

## 2. Intégration Stricte avec l'Existant (`02-referentials` & `03-sales-flow`)

### 2.1 Factures (`com_facture`) & Échéancier (`com_echeancier_paiement`)
- **Invariant financier immuable :**
  $$\text{reliquat\_tnd} = \text{net\_a\_payer\_ttc} - \text{montant\_avoirs\_tnd} - \text{montant\_regle\_tnd}$$
  *(Rappel : `net_a_payer_ttc = montant_ttc + penalite_appliquee_tnd` ; hors pénalité de retard, `net_a_payer_ttc === montant_ttc`.)*
- **Éligibilité stricte au lettrage :**
  - Seules les factures dont `statut_facture === 'VALIDEE'` et `reliquat_tnd > 0.000` appartenant au **même `(tenant_id, client_id)`** sont éligibles.
  - Les factures aux statuts `EN_COURS`, `EN_VALIDATION`, `ANNULEE` ou `ANNULEE_PAR_AVOIR` sont systématiquement rejetées (`400 Bad Request`, `ERR-PAY-INVOICE-NOT-ELIGIBLE`).
- **Impact atomique d'un lettrage :**
  - Incrémente `com_facture.montant_regle_tnd += montant_impute_tnd`.
  - Recalcule `com_facture.reliquat_tnd = net_a_payer_ttc - montant_avoirs_tnd - montant_regle_tnd`.
  - Met à jour `com_facture.statut_reglement` :
    - `REGLEE_TOTALEMENT` si `reliquat_tnd === 0.000` et `montant_regle_tnd > 0.000` ;
    - `REGLEE_PARTIELLEMENT` si `montant_regle_tnd > 0.000` et `reliquat_tnd > 0.000` ;
    - `NON_REGLEE` si `montant_regle_tnd === 0.000` (cas d'un délettrage ou impayé total).
  - Solde les tranches correspondantes de **`com_echeancier_paiement`** (statuts réels Prisma : `EN_ATTENTE`, `REGLEE_PARTIELLEMENT`, `REGLEE`, `ANNULEE`) :
    - Si `echeance_id` est explicitement fourni : imputation directe sur la tranche ciblée (plafonnée au reliquat de la tranche `montant_tnd - montant_regle_tnd`).
    - Sinon (mode standard) : ventilation automatique **FIFO** sur les tranches non annulées de la facture par ordre `date_echeance ASC, numero_tranche ASC`.
- **Garde-fou `cancel-validation` (`03-sales-flow`) :**
  - Une facture ayant `montant_regle_tnd > 0.000` (ou au moins une ligne de lettrage `ACTIF`) ne peut plus subir `POST /api/sales/invoices/:id/cancel-validation` (`409 Conflict`, `ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE`).

### 2.2 Encours Client (`ref_client.encours_consomme_tnd`)
L'encours consommé du client est mis à jour atomiquement sous verrou `SELECT ... FOR UPDATE` sur la ligne `ref_client` :
- **Espèces (`ESPECES`) & Virement (`VIREMENT`) :** le règlement passe directement à `ENCAISSE` à la validation ; `ref_client.encours_consomme_tnd` est décrémenté immédiatement de `montant_total_tnd` (plancher `0.000`), et le montant effectivement libéré est mémorisé dans `com_reglement.encours_libere_tnd`.
- **Chèque (`CHEQUE`) & Traite (`EFFET_TRAITE`) :** régi par le paramètre général `ENCOURS_LIBERATION_CHEQUE_TRAITE` du tenant :
  - **`A_LA_RECEPTION` :** `ref_client.encours_consomme_tnd` est décrémenté dès la création en `EN_PORTEFEUILLE` (`encours_libere_tnd = montant_total_tnd`). En cas de rejet **`IMPAYE`** ou d'annulation **`ANNULE`**, `ref_client.encours_consomme_tnd` est **ré-incrémenté atomiquement** de `encours_libere_tnd` et `encours_libere_tnd` est remis à `0.000`.
  - **`A_L_ENCAISSEMENT` (défaut conservateur) :** `ref_client.encours_consomme_tnd` reste inchangé tant que la pièce est `EN_PORTEFEUILLE` ou `REMIS_EN_BANQUE` (`encours_libere_tnd = 0.000`). Il est décrémenté uniquement lors du passage à **`ENCAISSE`** (`POST /api/payments/:id/clear`). En cas d'**`IMPAYE`**, la facture est ré-ouverte et l'encours n'a jamais été libéré prématurément (aucun risque de sous-estimation du risque client).

### 2.3 Paramètres Généraux Seedables (`ref_parametre_general`)
Aucun seuil légal ni taux fiscal n'est codé en dur. Les 5 clés suivantes sont seedées de manière **idempotente** (`upsert` sur `(tenant_id, code)`) pour chaque tenant :

| Code (`ref_parametre_general`) | Type (`GeneralParameterValueType`) | Valeur défaut | Rôle métier |
| :--- | :---: | :---: | :--- |
| `PLAFOND_PAIEMENT_ESPECES_TND` | `DECIMAL_MILLIMES` | `5000.000` | Plafond configurable d'un règlement en espèces (TND). Valeur `0.000` = contrôle désactivé. |
| `PLAFOND_PAIEMENT_ESPECES_MODE` | `STRING` | `ALERTE` | Comportement en cas de dépassement : `ALERTE` (enregistrement autorisé avec flag `alerte_plafond_especes = true` + trace audit) ou `BLOCAGE` (rejet `400 Bad Request`, `ERR-PAY-CASH-LIMIT-EXCEEDED`). |
| `RS_TAUX_DEFAUT_PCT` | `PERCENT` | `1.00` | Taux de Retenue à la Source de repli lorsque `ref_modalite_paiement.taux_rs_defaut` vaut `0.00` ou n'est pas défini. |
| `RS_ASSIETTE_DEFAUT` | `STRING` | `TTC` | Assiette par défaut de calcul de la RS : `TTC` (pratique légale tunisienne standard) ou `HT`. |
| `ENCOURS_LIBERATION_CHEQUE_TRAITE` | `STRING` | `A_L_ENCAISSEMENT` | Politique de libération de `ref_client.encours_consomme_tnd` pour chèques/traites : `A_LA_RECEPTION` ou `A_L_ENCAISSEMENT`. |

### 2.4 Isolation Multi-Tenant, Exercice Fiscal & Précision Millimes
- **Multi-Tenant :** chaque nouvelle table porte `tenant_id` (`UUID NOT NULL`) en tête de tous les index et contraintes d'unicité. `tenant_id`, `user_id` et `correlation_id` proviennent exclusivement des headers internes `x-tenant-id`, `x-user-id`, `x-correlation-id` injectés par `apps/api-gateway`. Toute référence cross-tenant retourne `404 Not Found`.
- **Exercice fiscal `OPEN` :** avant toute création de règlement ou soumission de bordereau, `commercial-service` vérifie que `date_reglement` / `date_remise` appartient à un exercice fiscal au statut `OPEN` du tenant (`400 Bad Request`, `ERR-SALES-FISCAL-YEAR-CLOSED` sinon).
- **Précision millimes (zéro `float`) :** tous les montants TND sont stockés en `Decimal(15, 3)`, échangés en API en chaînes exactes à 3 décimales (`"990.000"`), et calculés en arithmétique entière `BigInt` + arrondi *Half-Up* (`halfUpDiv` de `@repo/fiscal-tn`). Les montants en toutes lettres sur le Reçu PDF utilisent `amountToWordsTnd(millimes, "fr" | "ar")` de `@repo/fiscal-tn`.

---

## 3. Modèle de Données Prisma (`apps/commercial-service` — `commercial_db`)

### 3.1 Extension d'Enum Existant & Nouvelles Énumérations

**Extension de `SalesDocumentType` (existant dans `schema.prisma`) :**
- Ajouter `PAYMENT` (séquence `REG-{YYYY}-{SEQ5}`) et `REMITTANCE` (séquence `BOR-{YYYY}-{SEQ5}`) afin de réutiliser `DocumentSequence` (`com_sequence_document`) sous `SELECT ... FOR UPDATE`.

**Nouvelles énumérations Prisma :**

| Enum Prisma | Valeurs |
| :--- | :--- |
| `TreasuryAccountType` | `CAISSE`, `BANQUE` |
| `TreasuryMovementType` | `ENCAISSEMENT`, `REMISE_BANQUE`, `REJET_IMPAYE`, `APPOINT_ENTREE`, `RETRAIT_TRANSFERT`, `ECART_CAISSE` |
| `TreasuryMovementDirection` | `ENTREE`, `SORTIE` |
| `PaymentStatus` | `BROUILLON`, `EN_PORTEFEUILLE`, `REMIS_EN_BANQUE`, `ENCAISSE`, `IMPAYE`, `ANNULE` |
| `AllocationStatus` | `ACTIF`, `ANNULE` |
| `WithholdingTaxBase` | `TTC`, `HT` |
| `WithholdingCertStatus` | `EN_ATTENTE`, `RECU` |
| `RemittanceType` | `CHEQUE`, `EFFET_ENCAISSEMENT`, `EFFET_ESCOMPTE` |
| `RemittanceStatus` | `BROUILLON`, `REMIS`, `CLOTURE` |
| `CashSessionStatus` | `OUVERTE`, `CLOTUREE` |

*(Réutilisation directe de `PaymentMethod` existant : `ESPECES`, `CHEQUE`, `EFFET_TRAITE`, `VIREMENT` et `ActiveStatus` : `ACTIF`, `INACTIF`.)*

### 3.2 Bloc A — `TreasuryAccount` (`ref_compte_tresorerie`) & `TreasuryMovement` (`tres_mouvement_compte`)

#### `TreasuryAccount` (`ref_compte_tresorerie`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé en tête de clé |
| `code` | `VARCHAR(30)` | `NOT NULL`, normalisé `trim().toUpperCase()`, `UNIQUE (tenant_id, code)` |
| `libelle_fr` | `VARCHAR(150)` | `NOT NULL` |
| `libelle_ar` | `VARCHAR(150)?` | Nullable |
| `type_compte` | `TreasuryAccountType` | `NOT NULL` (`CAISSE` \| `BANQUE`), non modifiable dès qu'un mouvement existe |
| `devise` | `CHAR(3)` | `NOT NULL`, défaut `"TND"` (V1 : `"TND"` uniquement) |
| `banque_nom` | `VARCHAR(120)?` | Obligatoire si `type_compte === 'BANQUE'`, null si `CAISSE` |
| `rib_iban` | `VARCHAR(34)?` | Obligatoire si `type_compte === 'BANQUE'` (RIB TN 20 chiffres ou IBAN), null si `CAISSE` |
| `agence` | `VARCHAR(120)?` | Optionnel si `BANQUE` |
| `solde_initial_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000`, non modifiable dès qu'un mouvement existe |
| `solde_courant_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` — **lecture seule** (maintenu atomiquement par `tres_mouvement_compte`) |
| `gestion_session_requise` | `BOOLEAN` | `NOT NULL`, défaut `false` — applicable **uniquement** si `type_compte === 'CAISSE'` (forcé `false` si `BANQUE`) |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` |

#### `TreasuryMovement` (`tres_mouvement_compte`) — Journal Immuable
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, compte_tresorerie_id, date_mouvement)`, `(tenant_id, session_caisse_id)` |
| `compte_tresorerie_id` | `UUID` | `NOT NULL`, FK → `ref_compte_tresorerie(id)` (`ON DELETE RESTRICT`) |
| `session_caisse_id` | `UUID?` | FK optionnelle → `tres_session_caisse(id)` (`ON DELETE RESTRICT`) |
| `reglement_id` | `UUID?` | FK optionnelle → `com_reglement(id)` (`ON DELETE RESTRICT`) |
| `bordereau_id` | `UUID?` | FK optionnelle → `tres_bordereau_remise(id)` (`ON DELETE RESTRICT`) |
| `type_mouvement` | `TreasuryMovementType` | `NOT NULL` (`ENCAISSEMENT`, `REMISE_BANQUE`, `REJET_IMPAYE`, `APPOINT_ENTREE`, `RETRAIT_TRANSFERT`, `ECART_CAISSE`) |
| `sens` | `TreasuryMovementDirection` | `NOT NULL` (`ENTREE` \| `SORTIE`) |
| `montant_tnd` | `DECIMAL(15,3)` | `NOT NULL`, `> 0.000` (valeur absolue en millimes) |
| `solde_avant_tnd` | `DECIMAL(15,3)` | `NOT NULL` |
| `solde_apres_tnd` | `DECIMAL(15,3)` | `NOT NULL` (`solde_avant + montant` si `ENTREE`, `solde_avant - montant` si `SORTIE`) |
| `date_mouvement` | `TIMESTAMPTZ` | `NOT NULL`, défaut `now()` |
| `reference_externe` | `VARCHAR(80)?` | Ex. N° règlement, N° bordereau, réf. transfert |
| `motif` | `TEXT?` | Obligatoire pour `APPOINT_ENTREE`, `RETRAIT_TRANSFERT`, `REJET_IMPAYE`, `ECART_CAISSE` |
| `created_at` / `created_by` | `TIMESTAMPTZ` / `UUID` | Immuable (aucun `UPDATE` ni `DELETE` autorisé sur cette table) |

### 3.3 Bloc B — `CustomerPayment` (`com_reglement`), `PaymentAllocation` (`com_reglement_lettrage`) & `WithholdingTax` (`com_retenue_source`)

#### `CustomerPayment` (`com_reglement`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, client_id)`, `(tenant_id, statut)`, `(tenant_id, mode_reglement, date_echeance_piece)`, `(tenant_id, date_reglement)` |
| `numero_reglement` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE (tenant_id, numero_reglement)` — format séquentiel annuel sans trou `REG-AAAA-NNNNN` |
| `exercice_comptable` | `INT` | `NOT NULL` |
| `client_id` | `UUID` | `NOT NULL`, FK → `ref_client(id)` (`ON DELETE RESTRICT`) |
| `date_reglement` | `DATE` | `NOT NULL` (dans un exercice fiscal `OPEN`) |
| `mode_reglement` | `PaymentMethod` | `NOT NULL` (`ESPECES`, `VIREMENT`, `CHEQUE`, `EFFET_TRAITE`) |
| `compte_tresorerie_id` | `UUID?` | FK → `ref_compte_tresorerie(id)` (`ON DELETE RESTRICT`) — **obligatoire** (`CAISSE` si `ESPECES`, `BANQUE` si `VIREMENT`), **optionnel** si `CHEQUE`/`EFFET_TRAITE` tant que `EN_PORTEFEUILLE` (renseigné à la remise en banque) |
| `session_caisse_id` | `UUID?` | FK → `tres_session_caisse(id)` (`ON DELETE RESTRICT`) — **obligatoire** uniquement si `mode_reglement === 'ESPECES'` ET `compte.gestion_session_requise === true` |
| `montant_encaisse_tnd` | `DECIMAL(15,3)` | `NOT NULL`, `> 0.000` (montant réel perçu) |
| `montant_rs_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000`, `>= 0.000` |
| `montant_total_tnd` | `DECIMAL(15,3)` | `NOT NULL`, invariant `montant_total_tnd = montant_encaisse_tnd + montant_rs_tnd` |
| `montant_lettre_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000`, `<= montant_total_tnd` |
| `solde_non_lettre_tnd` | `DECIMAL(15,3)` | `NOT NULL`, invariant `solde_non_lettre_tnd = montant_total_tnd - montant_lettre_tnd` (`>= 0.000`) |
| `reference_piece` | `VARCHAR(80)?` | **Obligatoire** si `mode_reglement !== 'ESPECES'` (N° chèque, N° traite, réf. virement) |
| `banque_emettrice` | `VARCHAR(120)?` | **Obligatoire** si `mode_reglement IN ('CHEQUE', 'EFFET_TRAITE')` |
| `tireur` | `VARCHAR(150)?` | Optionnel (pré-rempli par `client.raison_sociale` pour chèque/traite) |
| `date_echeance_piece` | `DATE?` | **Obligatoire** si `mode_reglement === 'EFFET_TRAITE'`, optionnelle si `CHEQUE` |
| `statut` | `PaymentStatus` | `NOT NULL` (`ENCAISSE` à la création si Espèces/Virement, `EN_PORTEFEUILLE` si Chèque/Traite) |
| `alerte_plafond_especes` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `encours_libere_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` — trace exacte du montant déjà déduit de `ref_client.encours_consomme_tnd` |
| `date_encaissement` | `DATE?` | Date d'encaissement effectif (`date_reglement` pour Espèces/Virement, date de sort bancaire pour Chèque/Traite) |
| `motif_rejet_id` | `UUID?` | FK → `ref_motif_action(id)` (`categorie_usage = MOTIF_REJET`) renseigné si `IMPAYE` |
| `motif_rejet` | `TEXT?` | Motif textuel du rejet bancaire ou d'annulation |
| `date_rejet` | `DATE?` | Date de déclaration d'impayé |
| `frais_rejet_tnd` | `DECIMAL(15,3)?` | Frais bancaires d'impayé optionnels (`>= 0.000`) |
| `notes` | `TEXT?` | Observations internes |
| `montant_lettres_fr` / `montant_lettres_ar` | `TEXT?` | Montant encaissé en toutes lettres FR/AR (`@repo/fiscal-tn`) figé pour le reçu PDF |
| Audit | Colonnes standard | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` |

#### `PaymentAllocation` (`com_reglement_lettrage`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, reglement_id)`, `(tenant_id, facture_id)`, `(tenant_id, statut)` |
| `reglement_id` | `UUID` | `NOT NULL`, FK → `com_reglement(id)` (`ON DELETE RESTRICT`) |
| `facture_id` | `UUID` | `NOT NULL`, FK → `com_facture(id)` (`ON DELETE RESTRICT`) |
| `echeance_id` | `UUID?` | FK optionnelle → `com_echeancier_paiement(id)` (`ON DELETE RESTRICT`) |
| `montant_impute_tnd` | `DECIMAL(15,3)` | `NOT NULL`, `> 0.000` |
| `date_lettrage` | `TIMESTAMPTZ` | `NOT NULL`, défaut `now()` |
| `statut` | `AllocationStatus` | `NOT NULL`, défaut `ACTIF` (`ACTIF` \| `ANNULE`) |
| `cancelled_at` / `cancelled_by` / `motif_annulation` | `TIMESTAMPTZ?` / `UUID?` / `TEXT?` | Renseignés en cas de délettrage ou d'impayé |
| `created_at` / `created_by` | `TIMESTAMPTZ` / `UUID` | Traçabilité |

#### `WithholdingTax` (`com_retenue_source`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, statut_certificat)` |
| `reglement_id` | `UUID` | `NOT NULL`, `UNIQUE`, FK → `com_reglement(id)` (`ON DELETE CASCADE`) |
| `taux_rs_pct` | `DECIMAL(5,2)` | `NOT NULL`, `> 0.00` et `<= 100.00` |
| `assiette_type` | `WithholdingTaxBase` | `NOT NULL`, défaut `TTC` (`TTC` \| `HT`) |
| `montant_assiette_tnd` | `DECIMAL(15,3)` | `NOT NULL`, `> 0.000` |
| `montant_rs_tnd` | `DECIMAL(15,3)` | `NOT NULL`, `> 0.000` — égal à `com_reglement.montant_rs_tnd` |
| `numero_certificat_rs` | `VARCHAR(80)?` | Obligatoire lorsque `statut_certificat === 'RECU'` |
| `date_certificat_rs` | `DATE?` | Obligatoire lorsque `statut_certificat === 'RECU'` |
| `statut_certificat` | `WithholdingCertStatus` | `NOT NULL`, défaut `EN_ATTENTE` (`EN_ATTENTE` \| `RECU`) |
| Audit | Colonnes standard | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` |

### 3.4 Bloc C — `BankRemittance` (`tres_bordereau_remise`) & `BankRemittanceLine` (`tres_bordereau_ligne`)

#### `BankRemittance` (`tres_bordereau_remise`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, statut)`, `(tenant_id, compte_banque_id)`, `(tenant_id, date_remise)` |
| `numero_bordereau` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE (tenant_id, numero_bordereau)` — format séquentiel annuel `BOR-AAAA-NNNNN` |
| `exercice_comptable` | `INT` | `NOT NULL` |
| `compte_banque_id` | `UUID` | `NOT NULL`, FK → `ref_compte_tresorerie(id)` (`ON DELETE RESTRICT`, doit être `type_compte = BANQUE` et `ACTIF`) |
| `type_bordereau` | `RemittanceType` | `NOT NULL` (`CHEQUE`, `EFFET_ENCAISSEMENT`, `EFFET_ESCOMPTE`) |
| `date_remise` | `DATE` | `NOT NULL` |
| `statut` | `RemittanceStatus` | `NOT NULL`, défaut `BROUILLON` (`BROUILLON`, `REMIS`, `CLOTURE`) |
| `nb_pieces` | `INT` | `NOT NULL`, défaut `0` |
| `montant_total_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` (somme des `montant_encaisse_tnd` des pièces du bordereau) |
| `notes` | `TEXT?` | Observations bancaires |
| `submitted_at` / `submitted_by` | `TIMESTAMPTZ?` / `UUID?` | Horodatage de remise effective en banque |
| `closed_at` | `TIMESTAMPTZ?` | Horodatage de clôture automatique |
| Audit | Colonnes standard | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` |

#### `BankRemittanceLine` (`tres_bordereau_ligne`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, bordereau_id)`, `(tenant_id, reglement_id)` |
| `bordereau_id` | `UUID` | `NOT NULL`, FK → `tres_bordereau_remise(id)` (`ON DELETE CASCADE`) |
| `reglement_id` | `UUID` | `NOT NULL`, FK → `com_reglement(id)` (`ON DELETE RESTRICT`) |
| `montant_tnd` | `DECIMAL(15,3)` | `NOT NULL` (copie de `reglement.montant_encaisse_tnd`) |
| Contraintes | `UNIQUE (tenant_id, bordereau_id, reglement_id)` | Un règlement ne peut appartenir qu'à un seul bordereau non annulé à la fois |

### 3.5 Bloc D — `CashSession` (`tres_session_caisse`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, compte_caisse_id, statut)`, `(tenant_id, date_ouverture)` |
| `compte_caisse_id` | `UUID` | `NOT NULL`, FK → `ref_compte_tresorerie(id)` (`ON DELETE RESTRICT`, `type_compte = CAISSE` et `gestion_session_requise = true`) |
| `caissier_user_id` | `UUID` | `NOT NULL` (identifiant `auth-service`, sans FK cross-DB) |
| `date_ouverture` | `TIMESTAMPTZ` | `NOT NULL`, défaut `now()` |
| `date_cloture` | `TIMESTAMPTZ?` | Renseignée à la Clôture Z |
| `statut` | `CashSessionStatus` | `NOT NULL`, défaut `OUVERTE` (`OUVERTE` \| `CLOTUREE`) |
| `fond_caisse_ouverture_tnd` | `DECIMAL(15,3)` | `NOT NULL`, `>= 0.000` |
| `total_entrees_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` (encaissements espèces + appoints) |
| `total_sorties_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` (retraits/transferts) |
| `solde_theorique_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` — `fond_caisse_ouverture_tnd + total_entrees_tnd - total_sorties_tnd` |
| `solde_reel_compte_tnd` | `DECIMAL(15,3)?` | **Obligatoire** à la Clôture Z (`>= 0.000`) |
| `ecart_tnd` | `DECIMAL(15,3)?` | Calculé à la Clôture Z : `solde_reel_compte_tnd - solde_theorique_tnd` (positif = excédent, négatif = manquant) |
| `justification_ecart` | `TEXT?` | **Obligatoire** (`>= 10` car.) si `ecart_tnd !== 0.000` |
| `cloture_par_user_id` | `UUID?` | Identifiant utilisateur ayant exécuté la Clôture Z |
| Audit | Colonnes standard | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` |

- **Index unique partiel PostgreSQL obligatoire (unicité de la session ouverte) :**
  ```sql
  CREATE UNIQUE INDEX tres_session_caisse_single_open_idx
    ON tres_session_caisse (tenant_id, compte_caisse_id)
    WHERE statut = 'OUVERTE';
  ```

---

## 4. Règles Métier Détaillées par Bloc

### 4.1 Bloc A — Comptes de Trésorerie & Journal des Mouvements
1. **Validation par type de compte :**
   - Si `type_compte === 'BANQUE'` : `banque_nom` et `rib_iban` sont obligatoires ; `gestion_session_requise` est forcé à `false` (toute tentative de le passer à `true` est rejetée `400 Bad Request`, `ERR-TREAS-SESSION-CASH-ONLY`).
   - Si `type_compte === 'CAISSE'` : `banque_nom`, `rib_iban` et `agence` sont ignorés/null ; `gestion_session_requise` vaut `false` par défaut.
2. **Activation / Désactivation de `gestion_session_requise` :**
   - Interdit de passer `gestion_session_requise` de `true` à `false` tant qu'une session `OUVERTE` existe sur ce compte (`409 Conflict`, `ERR-CASH-SESSION-OPEN-EXISTS`).
3. **Intégrité du solde (`solde_courant_tnd`) :**
   - À la création, `solde_courant_tnd = solde_initial_tnd`.
   - Aucune API CRUD ne peut modifier `solde_courant_tnd` directement. Toute variation s'effectue sous verrou `SELECT ... FOR UPDATE` sur `ref_compte_tresorerie`, en écrivant simultanément une ligne immuable dans `tres_mouvement_compte` avec `solde_avant_tnd` et `solde_apres_tnd`.
4. **Désactivation logique :** un compte ayant une session `OUVERTE` ou des bordereaux en cours ne peut être désactivé (`409 Conflict`, `ERR-TREAS-ACCOUNT-IN-USE`). Suppression physique strictement interdite.

### 4.2 Bloc B — Règlements Clients, Retenue à la Source (RS) & Lettrage
1. **Règles d'enregistrement (`POST /api/payments`) :**
   - Contrôle `client_id` existant dans le tenant (`404` sinon) et `date_reglement` dans un exercice fiscal `OPEN` (`400`, `ERR-SALES-FISCAL-YEAR-CLOSED`).
   - `montant_encaisse_tnd > 0.000` obligatoire.
   - **Contrôle mode de règlement :**
     - `ESPECES` : `compte_tresorerie_id` obligatoire (`type_compte === 'CAISSE'`, `statut === 'ACTIF'`).
       - Si `compte.gestion_session_requise === true` : recherche de la session `OUVERTE` sur ce compte ; si absente → rejet `409 Conflict` (`ERR-CASH-NO-OPEN-SESSION`). Si présente → rattachement automatique `session_caisse_id = openSession.id`.
       - Contrôle plafond espèces (`PLAFOND_PAIEMENT_ESPECES_TND` & `PLAFOND_PAIEMENT_ESPECES_MODE`) : si `plafond > 0` et `montant_encaisse_tnd > plafond`, alors `BLOCAGE` → `400 Bad Request` (`ERR-PAY-CASH-LIMIT-EXCEEDED`), ou `ALERTE` → `alerte_plafond_especes = true`.
       - Statut immédiat : **`ENCAISSE`**, `date_encaissement = date_reglement`, écriture `tres_mouvement_compte` (`ENCAISSEMENT`, `ENTREE`, `montant_encaisse_tnd`), mise à jour `solde_courant_tnd` (et totaux de session si rattachée).
     - `VIREMENT` : `compte_tresorerie_id` obligatoire (`type_compte === 'BANQUE'`, `statut === 'ACTIF'`), `reference_piece` obligatoire. Statut immédiat : **`ENCAISSE`**, `date_encaissement = date_reglement`, écriture `tres_mouvement_compte` (`ENCAISSEMENT`, `ENTREE`, `montant_encaisse_tnd`).
     - `CHEQUE` : `reference_piece` et `banque_emettrice` obligatoires (`date_echeance_piece` optionnelle). `compte_tresorerie_id` est `null` à la réception. Statut immédiat : **`EN_PORTEFEUILLE`**. Aucun mouvement bancaire tant que non encaissé.
     - `EFFET_TRAITE` : `reference_piece`, `banque_emettrice` et `date_echeance_piece` obligatoires. `compte_tresorerie_id` est `null` à la réception. Statut immédiat : **`EN_PORTEFEUILLE`**.
2. **Calcul de la Retenue à la Source (RS) :**
   - Si le payload fournit `withholding_tax` (activé) :
     - `taux_rs_pct > 0` et `<= 100` ; `assiette_type` (`TTC` par défaut ou `HT`) ; `montant_assiette_tnd > 0`.
     - Si `montant_rs_tnd` n'est pas fourni explicitement, calcul exact en `BigInt` : `halfUpDiv(assietteMillimes * tauxBps, 10_000n)`. Si fourni explicitement, il doit correspondre au calcul ou rester strictement `> 0.000`.
     - `montant_total_tnd = montant_encaisse_tnd + montant_rs_tnd`.
     - Exemple normatif : facture de `1 000.000 TND`, RS `1.00 %` sur TTC = `10.000 TND`, client paie `990.000 TND` → `montant_encaisse_tnd = 990.000`, `montant_rs_tnd = 10.000`, `montant_total_tnd = 1 000.000` lettré intégralement sur la facture (reliquat = `0.000`).
     - Création simultanée de l'enregistrement `com_retenue_source` (`statut_certificat = EN_ATTENTE`, ou `RECU` si `numero_certificat_rs` + `date_certificat_rs` sont fournis dès la saisie).
   - Mise à jour ultérieure du certificat : `PATCH /api/payments/:id/withholding-certificate` (`numero_certificat_rs`, `date_certificat_rs` obligatoires → passe `statut_certificat = RECU`, publie `commercial.payment.withholding_cert_received`).
3. **Lettrage Multi-Factures (`allocations[]` à la création ou via `POST /api/payments/:id/allocations`) :**
   - Autorisé tant que `reglement.statut NOT IN ('IMPAYE', 'ANNULE')` et `solde_non_lettre_tnd > 0.000`.
   - Dans une même transaction ACID avec verrou `SELECT ... FOR UPDATE` (trié par `id ASC` pour éviter tout deadlock) sur le règlement, chaque facture cible et ses tranches d'échéancier :
     1. Vérifier que chaque facture appartient au même `(tenant_id, client_id)`, a `statut_facture === 'VALIDEE'` et `reliquat_tnd > 0.000`.
     2. Vérifier `montant_impute_tnd > 0.000` et `montant_impute_tnd <= facture.reliquat_tnd` (`400 Bad Request`, `ERR-PAY-ALLOCATION-EXCEEDS-INVOICE` sinon).
     3. Vérifier `SUM(allocations[].montant_impute_tnd) <= reglement.solde_non_lettre_tnd` (`400 Bad Request`, `ERR-PAY-ALLOCATION-EXCEEDS-BALANCE` sinon).
     4. Insérer les lignes `com_reglement_lettrage` (`statut = ACTIF`).
     5. Mettre à jour `com_reglement` (`montant_lettre_tnd`, `solde_non_lettre_tnd`), `com_facture` (`montant_regle_tnd`, `reliquat_tnd`, `statut_reglement`) et `com_echeancier_paiement` (FIFO ou tranche ciblée).
4. **Délettrage contrôlé (`DELETE /api/payments/:id/allocations/:allocationId`) :**
   - Requiert `payment:allocate` et un `motif` (`>= 5` car.).
   - Passe la ligne `com_reglement_lettrage` à `ANNULE` (jamais de suppression physique), recalcule en sens inverse `com_facture` (`montant_regle_tnd`, `reliquat_tnd`, `statut_reglement`), `com_echeancier_paiement` (en LIFO inverse ou sur la tranche liée), restitue `com_reglement.solde_non_lettre_tnd`, et publie `commercial.payment.deallocated`.
5. **Annulation d'un règlement (`POST /api/payments/:id/cancel`) :**
   - Autorisée uniquement sur un règlement `EN_PORTEFEUILLE` non encore remis en banque (ou exceptionnellement `ENCAISSE` en mode `VIREMENT`/`ESPECES` uniquement si la session de caisse liée n'est pas `CLOTUREE` ; si session `CLOTUREE` → `409 Conflict`, `ERR-CASH-SESSION-CLOSED`).
   - Exige un `motif` (`>= 10` car.), annule les lettrages actifs, ré-ouvre les factures/échéanciers, contre-passe l'encours libéré et (si `ENCAISSE`) enregistre un mouvement compensatoire sur le compte de trésorerie.
6. **Reçu de règlement PDF (`GET /api/payments/:id/receipt-pdf`) :**
   - Document bilingue FR/AR (`?lang=fr|ar`) incluant : en-tête société (MF, RNE, adresse), coordonnées client, `numero_reglement` (`dir="ltr"`), date, mode de règlement + références pièce (N°, banque, échéance), tableau des montants (`Montant encaissé`, `Retenue à la Source` si > 0, `Total imputé`), détail des factures lettrées (N° facture, montant imputé, reliquat restant) + solde d'avance éventuel, et **montant encaissé en toutes lettres** (`@repo/fiscal-tn`).

### 4.3 Bloc C — Portefeuille, Bordereaux de Remise & Gestion des Impayés
1. **Création & Édition d'un Bordereau (`POST /api/treasury/remittances`, `PATCH /api/treasury/remittances/:id`) :**
   - `compte_banque_id` doit être `type_compte === 'BANQUE'` et `statut === 'ACTIF'`.
   - Chaque `reglement_id` inclus doit : appartenir au tenant, être au statut **`EN_PORTEFEUILLE`**, ne pas déjà appartenir à un autre bordereau (`BROUILLON` ou `REMIS`), et correspondre au `type_bordereau` (`CHEQUE` → `mode_reglement = CHEQUE` ; `EFFET_ENCAISSEMENT`/`EFFET_ESCOMPTE` → `mode_reglement = EFFET_TRAITE`, sinon `400 Bad Request`, `ERR-REM-TYPE-MISMATCH`).
   - En `BROUILLON`, les pièces restent `EN_PORTEFEUILLE` ; `nb_pieces` et `montant_total_tnd` sont recalculés automatiquement.
2. **Validation / Soumission du Bordereau (`POST /api/treasury/remittances/:id/submit`) :**
   - Transaction ACID sous verrou sur le bordereau et toutes ses pièces :
     - Vérifie `statut === 'BROUILLON'`, `nb_pieces >= 1`, `date_remise` dans un exercice `OPEN`, et que toutes les pièces sont toujours `EN_PORTEFEUILLE`.
     - Attribue le numéro séquentiel `BOR-AAAA-NNNNN` si non encore attribué.
     - Bascule atomiquement **toutes les pièces** à **`REMIS_EN_BANQUE`** et renseigne `com_reglement.compte_tresorerie_id = bordereau.compte_banque_id`.
     - Passe le bordereau à **`REMIS`** (`submitted_at`, `submitted_by`) et publie `commercial.remittance.submitted`.
3. **Sort Bancaire — Marquer Encaissé (`POST /api/payments/:id/clear`) :**
   - Autorisé sur une pièce `CHEQUE` / `EFFET_TRAITE` au statut `REMIS_EN_BANQUE` (requiert `payment:clear_bounce`).
   - Transaction ACID :
     1. Passe `com_reglement.statut = ENCAISSE`, `date_encaissement = payload.date_encaissement ?? today`.
     2. Crédite `compte_banque.solde_courant_tnd += montant_encaisse_tnd` et insère `tres_mouvement_compte` (`REMISE_BANQUE`, `ENTREE`, `montant_encaisse_tnd`, `reglement_id`, `bordereau_id`).
     3. Si `ENCOURS_LIBERATION_CHEQUE_TRAITE === 'A_L_ENCAISSEMENT'` (i.e. `encours_libere_tnd === 0.000`) : décrémente `ref_client.encours_consomme_tnd` de `montant_total_tnd` (plancher `0.000`) et fixe `encours_libere_tnd`.
     4. Si toutes les pièces du bordereau parent sont désormais `ENCAISSE` ou `IMPAYE`, bascule automatiquement le bordereau à **`CLOTURE`** et publie `commercial.remittance.closed`.
     5. Publie `commercial.payment.cleared`.
4. **Sort Bancaire — Déclarer Impayé / Rejeté (`POST /api/payments/:id/bounce`) :**
   - Autorisé sur une pièce `CHEQUE` / `EFFET_TRAITE` au statut `REMIS_EN_BANQUE` (ou `EN_PORTEFEUILLE` en rejet direct, requiert `payment:clear_bounce`).
   - Exige `motif_rejet_id` (`ref_motif_action` de catégorie `MOTIF_REJET` du tenant) et/ou `motif_rejet` (`>= 5` car.). Accepte `date_rejet` et `frais_rejet_tnd` (`>= 0.000`).
   - **En une seule transaction ACID :**
     1. Passe `com_reglement.statut = IMPAYE`, enregistre `motif_rejet_id`, `motif_rejet`, `date_rejet`, `frais_rejet_tnd`.
     2. Annule toutes les lignes `com_reglement_lettrage` (`statut = ACTIF` → `ANNULE`), remet `montant_lettre_tnd = 0.000`, `solde_non_lettre_tnd = 0.000`.
     3. **Ré-ouvre automatiquement chaque facture impactée** (`com_facture`) : décrémente `montant_regle_tnd`, ré-incrémente `reliquat_tnd`, recalcule `statut_reglement` (`NON_REGLEE` ou `REGLEE_PARTIELLEMENT`), et ré-ouvre les tranches correspondantes de `com_echeancier_paiement` (`EN_ATTENTE` ou `REGLEE_PARTIELLEMENT`).
     4. Si `encours_libere_tnd > 0.000` (politique `A_LA_RECEPTION`) : **ré-incrémente** `ref_client.encours_consomme_tnd += encours_libere_tnd` et remet `encours_libere_tnd = 0.000`.
     5. Si `frais_rejet_tnd > 0.000` et `compte_tresorerie_id !== null` : débite `compte_banque.solde_courant_tnd -= frais_rejet_tnd` via `tres_mouvement_compte` (`REJET_IMPAYE`, `SORTIE`).
     6. Vérifie si le bordereau parent doit passer à **`CLOTURE`**.
     7. Publie **`commercial.payment.bounced`** (avec la liste des factures ré-ouvertes et leurs nouveaux reliquats, prêt pour le futur module Recouvrement).

### 4.4 Bloc D — Sessions de Caisse Optionnelles (`tres_session_caisse`)
1. **Ouverture (`POST /api/treasury/sessions/open`) :**
   - Vérifie que `compte_caisse_id` appartient au tenant, est `ACTIF`, a `type_compte === 'CAISSE'` et `gestion_session_requise === true` (`400 Bad Request`, `ERR-CASH-SESSION-NOT-REQUIRED` sinon).
   - Vérifie qu'aucune session `OUVERTE` n'existe déjà sur ce compte (`409 Conflict`, `ERR-CASH-SESSION-ALREADY-OPEN`).
   - Initialise `fond_caisse_ouverture_tnd` (pré-rempli par défaut par `compte.solde_courant_tnd`, modifiable avec contrôle `>= 0.000`), `total_entrees_tnd = 0.000`, `total_sorties_tnd = 0.000`, `solde_theorique_tnd = fond_caisse_ouverture_tnd`, `statut = OUVERTE`, et publie `commercial.cash_session.opened`.
2. **Opérations pendant la session :**
   - Chaque encaissement espèces sur ce compte incrémente atomiquement `total_entrees_tnd` et `solde_theorique_tnd`.
   - Mouvements manuels (`POST /api/treasury/sessions/:id/movements`) :
     - `APPOINT_ENTREE` (`ENTREE`) : augmente `compte.solde_courant_tnd`, `session.total_entrees_tnd` et `session.solde_theorique_tnd`.
     - `RETRAIT_TRANSFERT` (`SORTIE`) : motif obligatoire (`>= 5` car.), contrôle `montant_tnd <= session.solde_theorique_tnd` (`400 Bad Request`, `ERR-CASH-INSUFFICIENT-BALANCE` sinon), optionnellement `compte_destination_id` (crédite atomiquement le compte coffre/banque cible), augmente `session.total_sorties_tnd` et décrémente `session.solde_theorique_tnd`.
3. **Clôture Z (`POST /api/treasury/sessions/:id/close`) :**
   - Vérifie `statut === 'OUVERTE'` (`409 Conflict`, `ERR-CASH-SESSION-CLOSED` sinon).
   - Exige `solde_reel_compte_tnd >= 0.000`.
   - Calcule `ecart_tnd = solde_reel_compte_tnd - solde_theorique_tnd`.
   - Si `ecart_tnd !== 0.000` :
     - Exige `justification_ecart` non vide (`>= 10` car., sinon `400 Bad Request`, `ERR-CASH-VARIANCE-JUSTIFICATION-REQUIRED`).
     - Enregistre une écriture d'ajustement `ECART_CAISSE` (`ENTREE` si `ecart_tnd > 0`, `SORTIE` si `ecart_tnd < 0`, montant `|ecart_tnd|`) dans `tres_mouvement_compte` afin que `compte.solde_courant_tnd` reflète le comptage physique réel.
   - Passe `statut = CLOTUREE`, fige `date_cloture = now()`, `cloture_par_user_id = user_id` (verrouillage définitif : aucun encaissement ni mouvement ultérieur autorisé sur cette session), et publie `commercial.cash_session.closed`.
4. **Rapport de Clôture Z PDF (`GET /api/treasury/sessions/:id/z-report-pdf`) :**
   - Disponible sur toute session `CLOTUREE` : identification caisse & caissier, dates d'ouverture/clôture, fond de caisse, récapitulatif des encaissements espèces, appoints, retraits/transferts, solde théorique, solde réel compté, écart + justification éventuelle, et liste détaillée des mouvements.

---

## 5. Catalogue des Codes d'Erreur Métier (`04-payments-collections`)

| Code | HTTP | Contexte |
| :--- | :-: | :--- |
| `ERR-TREAS-ACCOUNT-DUPLICATE` | `409` | Code compte de trésorerie déjà utilisé dans le tenant (insensible à la casse) |
| `ERR-TREAS-SESSION-CASH-ONLY` | `400` | `gestion_session_requise = true` tenté sur un compte de type `BANQUE` |
| `ERR-TREAS-BANK-FIELDS-REQUIRED` | `400` | `banque_nom` ou `rib_iban` manquant pour un compte de type `BANQUE` |
| `ERR-TREAS-ACCOUNT-IN-USE` | `409` | Désactivation/modification structurelle impossible (mouvements, session ouverte ou bordereau actif) |
| `ERR-PAY-ACCOUNT-TYPE-MISMATCH` | `400` | Compte `BANQUE` utilisé pour `ESPECES`, ou compte `CAISSE` utilisé pour `VIREMENT`/bordereau |
| `ERR-PAY-PIECE-REF-REQUIRED` | `400` | `reference_piece`, `banque_emettrice` ou `date_echeance_piece` (traite) manquant |
| `ERR-PAY-CASH-LIMIT-EXCEEDED` | `400` | `montant_encaisse_tnd > PLAFOND_PAIEMENT_ESPECES_TND` alors que le mode est `BLOCAGE` |
| `ERR-PAY-INVOICE-NOT-ELIGIBLE` | `400` | Facture non `VALIDEE`, reliquat nul, ou appartenant à un autre client/tenant |
| `ERR-PAY-ALLOCATION-EXCEEDS-INVOICE` | `400` | `montant_impute_tnd > facture.reliquat_tnd` (ou dépassement du reliquat de la tranche) |
| `ERR-PAY-ALLOCATION-EXCEEDS-BALANCE` | `400` | Somme des imputations supérieure à `reglement.solde_non_lettre_tnd` |
| `ERR-PAY-INVALID-TRANSITION` | `409` | Transition de statut règlement interdite (ex. `clear`/`bounce` sur `ESPECES`, annulation sur `REMIS_EN_BANQUE`) |
| `ERR-PAY-WITHHOLDING-NOT-FOUND` | `404` | Tentative de mise à jour de certificat RS sur un règlement sans retenue à la source |
| `ERR-REM-TYPE-MISMATCH` | `400` | Pièce incompatible avec `type_bordereau` (ex. traite dans un bordereau `CHEQUE`) |
| `ERR-REM-PAYMENT-NOT-IN-PORTFOLIO` | `409` | Pièce non `EN_PORTEFEUILLE` ou déjà incluse dans un autre bordereau actif |
| `ERR-REM-EMPTY` | `400` | Tentative de validation d'un bordereau sans aucune pièce |
| `ERR-CASH-SESSION-NOT-REQUIRED` | `400` | Ouverture de session demandée sur un compte où `gestion_session_requise = false` |
| `ERR-CASH-SESSION-ALREADY-OPEN` | `409` | Une session `OUVERTE` existe déjà pour ce compte caisse |
| `ERR-CASH-NO-OPEN-SESSION` | `409` | Encaissement espèces rejeté : `gestion_session_requise = true` mais aucune session `OUVERTE` |
| `ERR-CASH-SESSION-OPEN-EXISTS` | `409` | Désactivation de `gestion_session_requise` impossible tant qu'une session est `OUVERTE` |
| `ERR-CASH-SESSION-CLOSED` | `409` | Opération interdite sur une session déjà `CLOTUREE` |
| `ERR-CASH-INSUFFICIENT-BALANCE` | `400` | Retrait/transfert supérieur au `solde_theorique_tnd` de la session |
| `ERR-CASH-VARIANCE-JUSTIFICATION-REQUIRED` | `400` | Clôture Z avec `ecart_tnd !== 0.000` sans `justification_ecart` (`>= 10` car.) |

---

## 6. Permissions RBAC & Événements Kafka

### 6.1 Extension du Catalogue Global `Permission` (`apps/auth-service` — Module `TREASURY`)

| Code Permission | Type | Module | Clé i18n (`label_key`) | Portée |
| :--- | :---: | :--- | :--- | :--- |
| `menu:treasury` | `MENU` | `TREASURY` | `permissions.treasury.menuTreasury` | Accès au menu parent **Trésorerie & Règlements** |
| `treasury:read` | `ACTION` | `TREASURY` | `permissions.treasury.read` | Consultation comptes, mouvements, règlements, portefeuille, bordereaux, sessions, PDF |
| `treasury:accounts_manage` | `ACTION` | `TREASURY` | `permissions.treasury.accountsManage` | Création, édition et activation/désactivation des comptes `CAISSE` / `BANQUE` |
| `payment:create` | `ACTION` | `TREASURY` | `permissions.treasury.paymentCreate` | Enregistrement d'un règlement client (avec RS et lettrage initial) et saisie certificat RS |
| `payment:allocate` | `ACTION` | `TREASURY` | `permissions.treasury.paymentAllocate` | Lettrage ultérieur d'une avance et délettrage motivé |
| `payment:cancel` | `ACTION` | `TREASURY` | `permissions.treasury.paymentCancel` | Annulation motivée d'un règlement éligible |
| `payment:clear_bounce` | `ACTION` | `TREASURY` | `permissions.treasury.paymentClearBounce` | Sort bancaire des pièces : Marquer Encaissé (`clear`) ou Déclarer Impayé (`bounce`) |
| `remittance:manage` | `ACTION` | `TREASURY` | `permissions.treasury.remittanceManage` | Création, modification et soumission des bordereaux de remise en banque |
| `cash_session:operate` | `ACTION` | `TREASURY` | `permissions.treasury.cashSessionOperate` | Ouverture de session de caisse et saisie de mouvements d'appoint/retrait |
| `cash_session:close` | `ACTION` | `TREASURY` | `permissions.treasury.cashSessionClose` | Exécution de la Clôture Z et validation des écarts de caisse |

### 6.2 Événements Kafka (`commercial.events` → `audit-service`)
Tous les événements respectent l'enveloppe standard `@repo/events` (`event_id`, `event_type`, `event_version`, `timestamp`, `tenant_id`, `user_id`, `correlation_id`, `payload`) définie dans [kafka-events.yaml](../../../04-contracts/kafka-events.yaml) :
- **Comptes :** `commercial.referential.created` / `updated` / `status_changed` avec `entity_type = TREASURY_ACCOUNT`.
- **Règlements & RS :** `commercial.payment.recorded`, `commercial.payment.allocated`, `commercial.payment.deallocated`, `commercial.payment.cleared`, `commercial.payment.bounced`, `commercial.payment.cancelled`, `commercial.payment.withholding_cert_received`.
- **Bordereaux :** `commercial.remittance.created`, `commercial.remittance.submitted`, `commercial.remittance.closed`.
- **Sessions de Caisse :** `commercial.cash_session.opened`, `commercial.cash_session.movement_recorded`, `commercial.cash_session.closed`.

---

## 7. Spécification UI & UX Professionnelle (`apps/erp-web`)

Conçue comme un poste de travail quotidien haute ergonomie (React 19, TanStack React Query, Tailwind CSS, shadcn/ui + primitives Radix, icônes `lucide-react`) en conformité absolue avec [06-ui-i18n-theming.md](../../../../.agent/rules/06-ui-i18n-theming.md) :
- **Zéro texte en dur** : toutes les chaînes passent par les namespaces i18n `treasury`, `payments`, `common`, `errors` (FR & AR complets). **Zéro `*` en dur dans les fichiers i18n**.
- **Astérisque obligatoire centralisé (`<Label required />`) :** correspondance `1:1` avec le schéma Zod / contrat API sur chaque formulaire, tiroir, modale et en-tête de colonne obligatoire, avec `aria-required` statique ou dynamique et légende discrète `* Champs obligatoires` / `* حقول إلزامية`.
- **Support RTL intégral :** propriétés logiques Tailwind exclusives (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `rounded-s-*`, `rounded-e-*`), icônes directionnelles `rtl:rotate-180`.
- **Isolation LTR stricte (`dir="ltr" className="tabular-nums"`)** sur tous les montants TND (3 décimales), soldes, taux RS, N° de règlements (`REG-*`), N° de bordereaux (`BOR-*`), N° de factures (`FAC-*`), N° de chèques/traites, RIB/IBAN et dates ISO.
- **Tokens sémantiques Clair / Sombre exclusifs** (`bg-background`, `bg-card`, `bg-muted`, `text-foreground`, `text-destructive`, `border-border`) + **4 états UI obligatoires** (*Loading Skeleton*, *Empty State*, *Error State + Réessayer*, *Success*).

### 7.1 Navigation Sidebar — Menu Parent « Trésorerie & Règlements » (`الخزينة والتحصيلات`)
Nouveau menu accordéon dépliable positionné juste après **Ventes** (visible uniquement si `menu:treasury` et au moins une permission `treasury:*` / `payment:*` / `remittance:*` / `cash_session:*`) :
- **Règlements Clients** (`/treasury/payments`)
- **Portefeuille & Bordereaux** (`/treasury/portfolio`) — badges compteurs discrets : *En portefeuille* (Amber) et *Impayés* (Rose si > 0)
- **Sessions de Caisse** (`/treasury/cash-sessions`) — pastille Emerald discrète si une session est actuellement `OUVERTE`
- **Comptes de Trésorerie** (`/treasury/accounts`)

### 7.2 Bouton Rapide « Encaisser » sur les Factures (`03-sales-flow`)
- Sur la **liste des Factures** (`/sales/invoices`, action contextuelle en ligne) et dans la **topbar du Workspace Facture** (`/sales/invoices/:id`) :
  - Visible sous `<Can permission="payment:create">` uniquement lorsque `statut_facture === 'VALIDEE'` et `reliquat_tnd > 0.000`.
  - Un clic navigue vers `/treasury/payments/new?invoiceId={facture.id}` en pré-remplissant automatiquement :
    - le **Client** ;
    - la **Facture pré-cochée** à `100 %` de son `reliquat_tnd` ;
    - le **mode de règlement** par défaut depuis `facture.modalite_paiement.mode_reglement` ;
    - le **calcul automatique de la RS** si `facture.modalite_paiement.taux_rs_defaut > 0.00` (proposant immédiatement `Net encaissé` + `RS` = `reliquat_tnd`).

### 7.3 Workspace Règlement & Lettrage « Zéro Friction » (`/treasury/payments/new` & `/:id`)
1. **En-tête & Contexte Client (grille 2 colonnes) :**
   - Combobox Client (`<Label required />`) affichant immédiatement : encours consommé / autorisé, total des factures échues (badge Rose), et **solde d'avances non lettrées disponibles** (avec lien rapide *« Lettrer une avance existante »*).
   - `Date de règlement` (`<Label required />`), `Mode de règlement` (`<Label required />` : Espèces / Virement / Chèque / Effet-Traite).
   - **Affichage conditionnel dynamique avec `<Label required />` :**
     - `Compte de trésorerie` (`<Label required />` si `ESPECES` [filtré `CAISSE`] ou `VIREMENT` [filtré `BANQUE`] ; masqué si `CHEQUE`/`EFFET_TRAITE`).
     - Si `ESPECES` et `compte.gestion_session_requise === true` : bandeau inline affichant la session active (caissier + heure d'ouverture) ou une alerte Rose bloquante avec bouton raccourci **« Ouvrir une session de caisse »**.
     - Si `mode !== 'ESPECES'` : `N° pièce / Référence` (`<Label required />`, `dir="ltr"`).
     - Si `mode IN ('CHEQUE', 'EFFET_TRAITE')` : `Banque émettrice` (`<Label required />`), `Tireur` (pré-rempli raison sociale), `Date d'échéance` (`<Label required={mode === 'EFFET_TRAITE'} />`).
   - **Alerte Plafond Espèces temps réel :** si `ESPECES` et `montant_encaisse_tnd > PLAFOND_PAIEMENT_ESPECES_TND`, bandeau Amber (mode `ALERTE`) ou Rose bloquant le bouton Enregistrer (mode `BLOCAGE`).
2. **Calculateur Retenue à la Source (RS) intégré :**
   - Switch *« Appliquer une Retenue à la Source (RS) »* (activé automatiquement si `taux_rs_defaut > 0`).
   - Champs `Taux RS (%)` (`<Label required />`), `Assiette` (`TTC` / `HT`), `Montant RS` (`dir="ltr" tabular-nums`), recalculant en temps réel la carte récapitulative :
     - **`Net encaissé`** + **`Retenue à la Source (RS)`** = **`Total disponible au lettrage`** (`text-lg font-bold tabular-nums` `dir="ltr"`).
   - Champs optionnels *« Certificat RS déjà reçu »* (`N° certificat` et `Date certificat`, dynamiquement `<Label required />` dès que coché).
3. **Grille de Lettrage Multi-Factures Haute Vitesse :**
   - Charge instantanément toutes les factures `VALIDEE` (`reliquat_tnd > 0`) du client, **triées par `date_echeance ASC`** avec badge Rose *« Échue (+N j) »* sur les factures dépassées.
   - **Bouton « Répartition automatique FIFO » :** ventile en 1 clic `montant_total_tnd` sur les factures les plus anciennes ; chaque ligne reste librement ajustable (plafonnée en temps réel à `min(reliquat_tnd, solde_restant)`).
   - Indicateur de pied de grille : `Total imputé` vs `Solde non lettré (Avance client)` en `dir="ltr" tabular-nums`.
4. **Détail d'un règlement enregistré (`/treasury/payments/:id`) :**
   - Boutons contextuels : *Télécharger Reçu PDF*, *Saisir certificat RS* (si `EN_ATTENTE`), *Imputer l'avance* (si `solde_non_lettre_tnd > 0`), *Délettrer une ligne*, *Marquer Encaissé* / *Déclarer Impayé* (si `REMIS_EN_BANQUE`), *Annuler*.

### 7.4 Écran Portefeuille & Bordereaux (`/treasury/portfolio`)
- **Bandeau 4 KPIs :** En portefeuille (nb + TND), Échus à remettre (nb + TND, Amber), Remis en attente de sort (nb + TND), Impayés du mois (nb + TND, Rose).
- **Onglet 1 — Portefeuille (`EN_PORTEFEUILLE`) :**
  - Filtres rapides : *Tous* | *Chèques* | *Traites* + filtre d'échéance (*Échus aujourd'hui*, *Cette semaine*, *Ce mois*).
  - Sélection multiple par cases à cocher (homogénéité automatique par type) + **barre flottante contextuelle « Créer un bordereau de remise (N pièces — X,XXX TND) »** ouvrant un tiroir léger demandant `Banque de dépôt` (`<Label required />`), `Type de bordereau` (`<Label required />`) et `Date de remise` (`<Label required />`).
- **Onglet 2 — Bordereaux de Remise (`tres_bordereau_remise`) :**
  - Liste des bordereaux (`BROUILLON`, `REMIS`, `CLOTURE`) avec action *Valider la remise*, *Télécharger Bordereau PDF*, et vue détaillée des pièces remises comportant les boutons 1 clic :
    - **« Marquer Encaissé »** (Emerald, confirmation légère avec `date_encaissement`) ;
    - **« Déclarer Impayé »** (Rose, modale exigeant `Motif de rejet` `<Label required />`, `Date de rejet`, `Frais de rejet` optionnels, et affichant un **aperçu explicite des factures qui seront ré-ouvertes** et de l'impact sur l'encours client).
- **Onglet 3 — Impayés (`IMPAYE`) :** historique filtrable des pièces rejetées avec motifs, frais et liens directs vers les factures ré-ouvertes.

### 7.5 Écran Sessions de Caisse (`/treasury/cash-sessions`) & Comptes (`/treasury/accounts`)
- **Sessions de Caisse :**
  - Sélecteur de caisse (filtré sur les caisses `gestion_session_requise = true` ; état vide pédagogique si aucune caisse n'utilise les sessions, avec lien vers `/treasury/accounts`).
  - **Bandeau visuel de la session active** (statut Emerald `OUVERTE`, caissier, fond de caisse, entrées, sorties, solde théorique `dir="ltr" tabular-nums`), ou bouton primaire **« Ouvrir une session de caisse »**.
  - Boutons *« Appoint (Entrée) »* et *« Retrait / Transfert »* (modale avec `Montant` `<Label required />` et `Motif` `<Label required />`) + journal temps réel des mouvements de la session.
  - **Assistant Clôture Z (modale/tiroir dédié) :** rappelle le solde théorique, exige **`Solde réel compté`** (`<Label required />`, `dir="ltr"`), calcule et met en évidence en temps réel **`Écart`** (Emerald si `0.000`, Amber/Rose si `!== 0.000`), active dynamiquement **`Justification de l'écart`** (`<Label required={ecart !== 0} />`), puis propose immédiatement le téléchargement du **Rapport Z PDF**.
- **Comptes de Trésorerie (`/treasury/accounts`) :**
  - Cartes / DataTable des comptes `CAISSE` et `BANQUE` avec solde courant `dir="ltr" tabular-nums`, badge `Session requise`, tiroir de création/édition (`Banque` et `RIB` dynamiquement `<Label required />` si `BANQUE` ; switch `Gestion par sessions de caisse` visible uniquement si `CAISSE`), et tiroir d'historique des mouvements (`GET /api/treasury/accounts/:id/movements`).

---

## 8. Plan d'Implémentation Incrémental Recommandé (Itération 7B — 3 Micro-Lots)

| Micro-Lot | Périmètre Backend (`commercial-service`, `api-gateway`, `auth-service`, `@repo/events`) | Périmètre Frontend (`apps/erp-web`) | Critères de clôture |
| :--- | :--- | :--- | :--- |
| **Lot 1 — Comptes de Trésorerie, Règlements, RS, Lettrage & Reçu PDF** | Migration Prisma Bloc A + Bloc B + extension `SalesDocumentType` (`PAYMENT`, `REMITTANCE`) + seed des 5 paramètres généraux + catalogue RBAC `TREASURY` (`auth-service`) ; modules `treasury-accounts` et `payments` (5 fichiers chacun) ; contrôle plafond espèces, RS + certificat, lettrage `1:N`/`N:1`/avances/délettrage sous `SELECT FOR UPDATE`, MAJ `com_facture`, `com_echeancier_paiement` et `ref_client.encours_consomme_tnd`, Reçu PDF FR/AR (`@repo/fiscal-tn`), événements `commercial.payment.*`. | Menu parent **Trésorerie & Règlements** (Sidebar RBAC + badges), écran **Comptes de Trésorerie** (+ mouvements), **bouton rapide « Encaisser »** sur liste & workspace Factures, **Workspace Règlement & Lettrage Zéro Friction** (FIFO, calculateur RS live, `<Label required />` conditionnel, Reçu PDF). | Tests unitaires & intégration RS + lettrage `1:N`/`N:1`/avance/délettrage, plafond espèces `ALERTE`/`BLOCAGE`, verrou `cancel-validation`, tests cross-tenant, UI FR/AR RTL + Dark/Light. |
| **Lot 2 — Portefeuille Chèques/Traites, Bordereaux & Gestion des Impayés** | Migration Prisma Bloc C (`tres_bordereau_remise`, `tres_bordereau_ligne`) ; module `treasury-remittances` (5 fichiers) + actions `POST /api/payments/:id/clear` et `POST /api/payments/:id/bounce` ; politique `ENCOURS_LIBERATION_CHEQUE_TRAITE`, réouverture atomique factures/échéancier/encours sur impayé, Bordereau de Remise PDF, événements `commercial.remittance.*` et `commercial.payment.cleared`/`bounced`. | Écran **Portefeuille & Bordereaux** (onglets Portefeuille / Bordereaux / Impayés, filtres échéances, sélection multiple + barre flottante création bordereau, aperçu PDF, actions rapides Encaissé / Impayé avec aperçu des factures ré-ouvertes). | Tests cycle complet `EN_PORTEFEUILLE → REMIS_EN_BANQUE → ENCAISSE` vs `IMPAYE`, vérification exacte réouverture `com_facture` + `com_echeancier_paiement` + `ref_client.encours_consomme_tnd` (les 2 politiques), cross-tenant. |
| **Lot 3 — Sessions de Caisse Optionnelles & Clôture Z** | Migration Prisma Bloc D (`tres_session_caisse` + index unique partiel `WHERE statut = 'OUVERTE'`) ; module `treasury-sessions` (5 fichiers) ; couplage conditionnel dans `payments` (`gestion_session_requise = true` → session ouverte obligatoire), appoint/retrait, Clôture Z + écriture `ECART_CAISSE`, Rapport Z PDF, événements `commercial.cash_session.*`. | Écran **Sessions de Caisse** (bandeau session active, ouverture, mouvements appoint/retrait, assistant Clôture Z avec calcul d'écart live + justification dynamiquement requise, Rapport Z PDF) + bandeau contrôle session dans Workspace Règlement. | Tests caisse sans session vs `gestion_session_requise = true`, unicité session ouverte, mouvements & contrôle solde, Clôture Z avec et sans écart, verrouillage post-clôture, cross-tenant. |
