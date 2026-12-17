# Spécification Fonctionnelle & Technique — 02 : Paramétrage Métier & Référentiels

- **Phase :** Phase 1 (MVP — Itération 5A)
- **Services impactés :** `apps/api-gateway`, `apps/auth-service` (catalogue `Permission`), `apps/commercial-service` (`commercial_db`), `apps/audit-service` (`audit_db`), `apps/erp-web`
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml), [test-vectors-fiscal.json](../../../04-contracts/test-vectors-fiscal.json)
- **Références architecture & métier :** [multi-tenant-isolation.md](../../../01-architecture/multi-tenant-isolation.md), [auth-security.md](../../../01-architecture/auth-security.md), [ui-i18n-theming.md](../../../01-architecture/ui-i18n-theming.md), [design-system.md](../../../01-architecture/design-system.md), [tn-tax-engine.md](../../../02-domain-rules/tn-tax-engine.md), [glossary-tn.md](../../../00-constitution/glossary-tn.md)

---

## 1. Objectif & Architecture Modulaire

Fournir l'ensemble du socle de **Paramétrage Métier et Référentiels** multi-tenant nécessaire au cycle commercial tunisien (`Devis → BL → Facture → Avoir`, tarification, échéanciers, recouvrement et pénalités de retard).

Conformément à la règle [01-stack-conventions.md](../../../../.agent/rules/01-stack-conventions.md), `apps/commercial-service` implémente strictement **10 modules métier** dans `src/modules/<module>/`, chacun découpé en **5 fichiers aux responsabilités inviolables** (`<module>.schema.ts`, `<module>.route.ts`, `<module>.controller.ts`, `<module>.service.ts`, `<module>.repository.ts`) :

| # | Module (`apps/commercial-service/src/modules/`) | Tables `commercial_db` |
| :-: | :--- | :--- |
| 1 | `system-parameters` | `ref_parametre_general` |
| 2 | `vocabularies` | `ref_type_vocabulaire`, `ref_vocabulaire`, `ref_vocabulaire_hierarchie` |
| 3 | `sectors` | `ref_secteur_zone` |
| 4 | `catalog` | `ref_famille_article`, `ref_sous_famille_article`, `ref_article_service` |
| 5 | `customer-categories` | `ref_categorie_client` |
| 6 | `customers` | `ref_client` |
| 7 | `price-lists` | `ref_fiche_tarif`, `ref_fiche_tarif_ligne` |
| 8 | `payment-terms` | `ref_modalite_paiement` |
| 9 | `reasons-dunning` | `ref_motif_action` |
| 10 | `penalty-formulas` | `ref_formule_penalite` |

---

## 2. Règles Transversales Inviolables

### 2.1 Isolation Multi-Tenant Stricte
- Chaque table référentielle possède une colonne `tenant_id` (`UUID`, `NOT NULL`) en tête des contraintes d'unicité et des index composites.
- `tenant_id` et `user_id` sont lus **exclusivement** depuis les headers internes `x-tenant-id` et `x-user-id` injectés par `apps/api-gateway`. Tout `tenant_id` envoyé dans le body ou les query params est ignoré/rejeté.
- Toute référence étrangère (`parent_id`, `parent_vocabulaire_id`, `child_vocabulaire_id`, `type_entite_id`, `famille_id`, `sous_famille_id`, `categorie_client_id`, `secteur_zone_id`, `modalite_paiement_id`, `scenario_relance_id`, `article_id`, `client_id`, `elements_lies_ids[]`) doit impérativement appartenir au **même `tenant_id`** que l'entité en cours de création/modification. Toute référence cross-tenant retourne `404 Not Found` (sans fuite d'existence).

### 2.2 Unicité Normalisée des Codes par Tenant
- Tous les identifiants métier (`code`, `code_client`) sont **normalisés** côté serveur (`trim().toUpperCase()`) avant validation et persistance, garantissant une unicité **insensible à la casse** au sein d'un même `tenant_id`.
- Deux tenants distincts (`Tenant A` et `Tenant B`) peuvent librement utiliser le même `code` (ex. `DR-TUN`, `SRV-001`, `CL-00001`).
- Tout doublon au sein d'un même tenant retourne `409 Conflict` avec un code erreur métier explicite (`ERR-*-DUPLICATE` / `CONFLICT`).

### 2.3 Préservation Historique vs Désactivation (`ACTIF` / `INACTIF`)
- **Interdiction de suppression physique destructrice :** Aucun référentiel utilisé ou référencé (enfants hiérarchiques, sous-familles, articles, clients, lignes tarifaires, catégories clients ou documents commerciaux) ne peut être supprimé physiquement.
- Le cycle de vie privilégié est la **désactivation logique** (`statut = INACTIF`, ou `OBSOLETE` pour un article) via un endpoint dédié `PATCH .../{id}/status`.
- Un élément désactivé est exclu des listes déroulantes de création de nouveaux enregistrements/documents mais reste lisible dans les historiques, filtres de consultation et états de reporting.

### 2.4 Précision Financière Tunisienne (Millimes) & Alignement `@repo/fiscal-tn`
- Tous les montants monétaires en TND sont stockés avec exactement **3 décimales (millimes)** (`Decimal(15, 3)` ou `Decimal(18, 3)` en PostgreSQL/Prisma) et échangés en API sous forme de chaînes décimales exactes à 3 décimales (`"125.500"`) ou d'entiers millimes pour le moteur `@repo/fiscal-tn`. Aucun `float` binaire n'est utilisé pour les calculs.
- Les attributs fiscaux des articles (`vat_code`, `taux_tva`, `fodec_applicable`) et des clients (`exonere_tva`, `fodec_exempt`, `stamp_duty_exempt`, `vat_suspension_cert_number`, `vat_suspension_po_ref`, `vat_suspension_valid_from`, `vat_suspension_valid_until`) mappent directement les entrées de `calculateDocumentTotals` dans [tn-tax-engine.md](../../../02-domain-rules/tn-tax-engine.md).

### 2.5 Colonnes Techniques d'Audit & Concurrence Optimiste
- Chaque table référentielle porte : `created_at` (`TIMESTAMPTZ`), `created_by` (`UUID`), `updated_at` (`TIMESTAMPTZ`), `updated_by` (`UUID`), `version_lock` (`INT`, défaut `1`, incrémenté à chaque mise à jour).
- Si le client transmet `version_lock` lors d'un `PATCH` et que la valeur ne correspond pas à la base, le service retourne `409 Conflict` (`ERR-CONCURRENCY-CONFLICT`).
- Toute mutation réussie (création, mise à jour, changement de statut) publie un événement asynchrone sur le topic Kafka `commercial.events` consommé de façon idempotente par `audit-service`.

---

## 3. Modèle de Données Prisma (`apps/commercial-service` — `commercial_db`)

### 3.1 Énumérations

| Enum Prisma | Valeurs |
| :--- | :--- |
| `ActiveStatus` | `ACTIF`, `INACTIF` |
| `ArticleStatus` | `ACTIF`, `INACTIF`, `OBSOLETE` |
| `GeneralParameterValueType` | `STRING`, `INTEGER`, `DECIMAL_MILLIMES`, `PERCENT`, `BOOLEAN` |
| `ArticleNature` | `BIEN`, `SERVICE`, `LICENCE`, `FORFAIT` |
| `ArticleType` | `SERVICE`, `LICENCE`, `BIEN`, `ELEMENT_FACTURATION` |
| `RiskLevel` | `SOLVABLE`, `MOYENNEMENT_SOLVABLE`, `A_RISQUE`, `PONCTUEL` |
| `CustomerType` | `MORALE`, `PHYSIQUE`, `ADMINISTRATION_PUBLIQUE` |
| `CustomerStatus` | `ACTIF`, `INACTIF`, `BLOQUE_RECOUVREMENT`, `CONTENTIEUX` |
| `PriceListScope` | `GLOBAL`, `CATEGORIE_CLIENT`, `CLIENT`, `CONTRAT` |
| `PriceListStatus` | `BROUILLON`, `ACTIVE`, `ARCHIVEE` |
| `PaymentMethod` | `ESPECES`, `CHEQUE`, `EFFET_TRAITE`, `VIREMENT` |
| `DueDateBase` | `DATE_FACTURATION`, `DATE_CONVENTION`, `DATE_LIVRAISON` |
| `ReasonUsageCategory` | `MOTIF_RECLAMATION`, `MOTIF_SOLDE_CMD`, `MOTIF_REJET`, `ACTION_RECOUVREMENT`, `RESULTAT_RECOUVREMENT` |
| `TriggerMode` | `AUTOMATIQUE`, `CALENDAIRE`, `MANUEL` |

### 3.2 `GeneralParameter` (`ref_parametre_general`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé |
| `code` | `VARCHAR(60)` | `NOT NULL`, normalisé `UPPER`, unique sur `(tenant_id, code)` |
| `libelle_fr` | `VARCHAR(150)` | `NOT NULL` |
| `libelle_ar` | `VARCHAR(150)` | Nullable |
| `type_valeur` | `GeneralParameterValueType` | `NOT NULL` |
| `valeur_numerique` | `DECIMAL(18,3)` | Nullable — obligatoire si `type_valeur IN (INTEGER, DECIMAL_MILLIMES, PERCENT)` |
| `valeur_string` | `VARCHAR(500)` | Nullable — obligatoire si `type_valeur IN (STRING, BOOLEAN)` (`"true"` / `"false"` pour `BOOLEAN`) |
| `modifiable` | `BOOLEAN` | `NOT NULL`, défaut `true` |
| `description` | `TEXT` | Nullable |
| Audit | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` | Obligatoires |

### 3.3 `VocabularyType` (`ref_type_vocabulaire`), `Vocabulary` (`ref_vocabulaire`) & `VocabularyHierarchy` (`ref_vocabulaire_hierarchie`)

#### `VocabularyType` (`ref_type_vocabulaire`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé |
| `code` | `VARCHAR(40)` | `NOT NULL`, unique sur `(tenant_id, code)` |
| `libelle_fr` | `VARCHAR(120)` | `NOT NULL` |
| `libelle_ar` | `VARCHAR(120)` | Nullable |
| `is_hierarchical` | `BOOLEAN` | `NOT NULL`, défaut `true` |
| `is_system` | `BOOLEAN` | `NOT NULL`, défaut `true` |
| Audit | Colonnes standard | Obligatoires |

#### `Vocabulary` (`ref_vocabulaire`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, type_vocabulaire_id)` |
| `type_vocabulaire_id` | `UUID` | `NOT NULL`, FK → `ref_type_vocabulaire(id)` (`ON DELETE RESTRICT`) |
| `code` | `VARCHAR(40)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,40}$`, unique sur `(tenant_id, type_vocabulaire_id, code)` |
| `libelle_fr` | `VARCHAR(150)` | `NOT NULL` |
| `libelle_ar` | `VARCHAR(150)` | Nullable |
| `ordre_affichage` | `INT` | `NOT NULL`, défaut `0` |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

#### `VocabularyHierarchy` (`ref_vocabulaire_hierarchie`)
Table d'association dédiée matérialisant la hiérarchie orientée acyclique (DAG) multi-niveaux entre vocabulaires existants d'un même tenant, indépendamment de leur `TypeVocabulaire` :

| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, parent_vocabulaire_id)` et `(tenant_id, child_vocabulaire_id)` |
| `parent_vocabulaire_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) |
| `child_vocabulaire_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL`, défaut `now()` |
| `created_by` | `UUID` | `NOT NULL` |

- **Contraintes d'intégrité :**
  - Unicité stricte : `UNIQUE (tenant_id, parent_vocabulaire_id, child_vocabulaire_id)`.
  - Interdiction d'auto-référence : `CHECK (parent_vocabulaire_id <> child_vocabulaire_id)`.
  - Isolation `tenant_id` : père et fils doivent impérativement appartenir au même `tenant_id`.

### 3.4 `SectorZone` (`ref_secteur_zone`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, parent_id)`, `(tenant_id, type_entite_id)` et `(tenant_id, path)` |
| `code` | `VARCHAR(20)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,20}$`, unique sur `(tenant_id, code)` |
| `libelle_fr` | `VARCHAR(120)` | `NOT NULL` (3–120 car.) |
| `libelle_ar` | `VARCHAR(120)` | Nullable |
| `type_entite_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — doit appartenir au `TypeVocabulaire` de code `TYPE_ENTITE` du même `tenant_id` |
| `parent_id` | `UUID` | Nullable, FK récursive → `ref_secteur_zone(id)` (`ON DELETE RESTRICT`) |
| `path` | `VARCHAR(1024)` | `NOT NULL`, indexé — chemin matérialisé technique basé sur les `id` UUID immuables (`/<id_racine>/<id_parent>/<id_courant>/`), maintenu automatiquement côté service (lecture seule API) |
| `responsable_user_id` | `UUID` | Nullable (identifiant utilisateur `auth-service`, sans FK cross-DB) |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| `description` | `TEXT` | Nullable |
| Audit | Colonnes standard | Obligatoires |

### 3.5 Catalogue Articles : `ArticleFamily`, `ArticleSubFamily`, `ArticleService`

#### `ArticleFamily` (`ref_famille_article`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé |
| `code` | `VARCHAR(20)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,20}$`, unique sur `(tenant_id, code)` |
| `libelle_fr` / `libelle_ar` | `VARCHAR(120)` | `libelle_fr` `NOT NULL`, `libelle_ar` nullable |
| `nature` | `ArticleNature` | `NOT NULL`, défaut `SERVICE` |
| `taux_tva_defaut` | `DECIMAL(5,2)` | `NOT NULL`, défaut `19.00` (taux TN autorisés `0.00`, `7.00`, `13.00`, `19.00`, ou `[0..100]`) |
| `fodec_applicable_defaut` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `compte_produit` | `VARCHAR(20)` | `NOT NULL`, numérique 6 à 12 chiffres (`^\d{6,12}$`, ex. `706100`) |
| `axe_analytique_code` | `VARCHAR(30)` | Nullable |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

#### `ArticleSubFamily` (`ref_sous_famille_article`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, famille_id)` et `(tenant_id, parent_id)` |
| `code` | `VARCHAR(20)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,20}$`, unique sur `(tenant_id, code)` |
| `famille_id` | `UUID` | `NOT NULL`, FK → `ref_famille_article(id)` (`ON DELETE RESTRICT`) |
| `parent_id` | `UUID` | Nullable, FK récursive → `ref_sous_famille_article(id)` (`ON DELETE RESTRICT`, même `famille_id`) |
| `libelle_fr` / `libelle_ar` | `VARCHAR(120)` | `libelle_fr` `NOT NULL` |
| `remise_max_pct` | `DECIMAL(5,2)` | Nullable, `[0.00..100.00]` |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| `description` | `TEXT` | Nullable |
| Audit | Colonnes standard | Obligatoires |

#### `ArticleService` (`ref_article_service`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, famille_id)` et `(tenant_id, sous_famille_id)` |
| `code` | `VARCHAR(30)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,30}$`, unique sur `(tenant_id, code)` |
| `type_article` | `ArticleType` | `NOT NULL`, défaut `SERVICE` |
| `designation_fr` / `designation_ar` | `VARCHAR(200)` | `designation_fr` `NOT NULL` (non modifiable en vente) |
| `famille_id` | `UUID` | `NOT NULL`, FK → `ref_famille_article(id)` (`ON DELETE RESTRICT`) |
| `sous_famille_id` | `UUID` | `NOT NULL`, FK → `ref_sous_famille_article(id)` (`ON DELETE RESTRICT`) |
| `unite_mesure` | `VARCHAR(40)` | `NOT NULL`, défaut `'FORFAIT'` (ex. `FORFAIT`, `UNITE`, `LICENCE`, `JOUR`, `HEURE` ou code vocabulaire `UNITE_MESURE`) |
| `prix_unitaire_ht` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000`, `>= 0` (exactement 3 décimales — millimes) |
| `vat_code` | `VARCHAR(20)` | `NOT NULL`, défaut `'TVA_19'` (aligné `@repo/fiscal-tn` : `TVA_0`, `TVA_7`, `TVA_13`, `TVA_19`) |
| `taux_tva` | `DECIMAL(5,2)` | `NOT NULL`, défaut `19.00`, `[0..100]` |
| `fodec_applicable` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `prix_verrouille_facture` | `BOOLEAN` | `NOT NULL`, défaut `true` |
| `elements_lies_ids` | `JSONB` | `NOT NULL`, défaut `[]` — tableau d'`UUID` d'autres `ref_article_service` du même tenant |
| `statut` | `ArticleStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

### 3.6 `CustomerCategory` (`ref_categorie_client`) & `Customer` (`ref_client`)

#### `CustomerCategory` (`ref_categorie_client`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé |
| `code` | `VARCHAR(20)` | `NOT NULL`, normalisé `UPPER`, unique sur `(tenant_id, code)` |
| `libelle_fr` / `libelle_ar` | `VARCHAR(100)` | `libelle_fr` `NOT NULL` |
| `niveau_risque` | `RiskLevel` | `NOT NULL`, défaut `MOYENNEMENT_SOLVABLE` |
| `encours_defaut_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000`, `>= 0` |
| `remise_max_pct` | `DECIMAL(5,2)` | Nullable, défaut `10.00`, `[0..100]` |
| `delai_alerte_contentieux_j` | `INT` | `NOT NULL`, défaut `60`, `>= 1` |
| `blocage_auto_impaye` | `BOOLEAN` | `NOT NULL`, défaut `true` |
| `scenario_relance_id` | `UUID` | Nullable, FK → `ref_motif_action(id)` (`ON DELETE RESTRICT`) |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

#### `Customer` (`ref_client`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, matricule_fiscal)`, `(tenant_id, categorie_client_id)`, `(tenant_id, secteur_zone_id)` |
| `code_client` | `VARCHAR(20)` | `NOT NULL`, normalisé `UPPER`, auto-généré (`CL-00001`, ...) si omis, unique sur `(tenant_id, code_client)` |
| `raison_sociale` | `VARCHAR(200)` | `NOT NULL` |
| `type_client` | `CustomerType` | `NOT NULL`, défaut `MORALE` |
| `matricule_fiscal` | `VARCHAR(30)` | `NOT NULL`, normalisé `UPPER`. Unicité vérifiée par `tenant_id` parmi les clients actifs (`ERR-CLI-001`) |
| `registre_rne` | `VARCHAR(40)` | Nullable |
| `email_facturation` | `VARCHAR(150)` | `NOT NULL`, format email RFC 5322 |
| `telephone` | `VARCHAR(30)` | `NOT NULL` |
| `adresse` | `TEXT` | `NOT NULL` |
| `categorie_client_id` | `UUID` | `NOT NULL`, FK → `ref_categorie_client(id)` (`ON DELETE RESTRICT`) |
| `niveau_risque` | `RiskLevel` | `NOT NULL` (hérité par défaut de `categorie_client` à la création, surchargeable) |
| `secteur_zone_id` | `UUID` | `NOT NULL`, FK → `ref_secteur_zone(id)` (`ON DELETE RESTRICT`) — référence n'importe quel nœud actif de `ref_secteur_zone` du même tenant |
| `commercial_user_id` | `UUID` | `NOT NULL` (identifiant utilisateur `auth-service`, sans FK cross-DB) |
| `modalite_paiement_id` | `UUID` | Nullable, FK → `ref_modalite_paiement(id)` (`ON DELETE RESTRICT`) |
| `encours_autorise_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000`, `>= 0` (pré-rempli depuis `categorie_client.encours_defaut_tnd`) |
| `encours_consomme_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` — **calculé / lecture seule** (jamais modifiable via API CRUD) |
| `exonere_tva` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `fodec_exempt` | `BOOLEAN` | `NOT NULL`, défaut `false` (aligné `@repo/fiscal-tn`) |
| `stamp_duty_exempt` | `BOOLEAN` | `NOT NULL`, défaut `false` (aligné `@repo/fiscal-tn`) |
| `vat_suspension_cert_number` | `VARCHAR(80)` | Nullable — obligatoire si `exonere_tva = true` |
| `vat_suspension_po_ref` | `VARCHAR(80)` | Nullable — référence bon de commande visé par le bureau de contrôle fiscal |
| `vat_suspension_valid_from` | `DATE` | Nullable — obligatoire si `exonere_tva = true` |
| `vat_suspension_valid_until` | `DATE` | Nullable — obligatoire si `exonere_tva = true`, contrainte `valid_until >= valid_from` |
| `statut` | `CustomerStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

### 3.7 `PriceList` (`ref_fiche_tarif`) & `PriceListLine` (`ref_fiche_tarif_ligne`)
- **`PriceList` :** `id`, `tenant_id`, `code` (`UNIQUE(tenant_id, code)`), `intitule` (`VARCHAR(150)`), `portee` (`GLOBAL | CATEGORIE_CLIENT | CLIENT | CONTRAT`), `client_id?` (FK), `categorie_client_id?` (FK), `devis_origine_id?` (`UUID`, lecture seule), `devise` (`CHAR(3)`, `'TND'` en V1), `date_debut` (`DATE`), `date_fin` (`DATE`, `>= date_debut`), `statut` (`BROUILLON | ACTIVE | ARCHIVEE`), colonnes d'audit.
- **`PriceListLine` :** `id`, `tenant_id`, `fiche_tarif_id` (FK `ON DELETE CASCADE`), `article_id` (FK `ON DELETE RESTRICT`), `qte_min` (`DECIMAL(12,3)`, défaut `1.000`), `qte_max` (`DECIMAL(12,3)`, défaut `999999.000`), `prix_unitaire_ht` (`DECIMAL(15,3)`, `>= 0`), `taux_remise_pct` (`DECIMAL(5,2)`, défaut `0.00`, `[0..100]`).

### 3.8 `PaymentTerm` (`ref_modalite_paiement`)
- `id`, `tenant_id`, `code` (`UNIQUE(tenant_id, code)`), `libelle_fr`, `libelle_ar?`, `mode_reglement` (`PaymentMethod`), `base_calcul_echeance` (`DueDateBase`), `nb_jours` (`INT >= 0`), `fin_de_mois` (`BOOLEAN`), `nb_echeances` (`INT >= 1`), `tranches_json` (`JSONB` : tableau d'objets `{ pct: number, jours: number }`), `taux_rs_defaut` (`DECIMAL(5,2)` indicatif `[0..100]`), `statut` (`ActiveStatus`), colonnes d'audit.

### 3.9 `ReasonAction` (`ref_motif_action`)
- `id`, `tenant_id`, `code` (`UNIQUE(tenant_id, code)`), `categorie_usage` (`ReasonUsageCategory`), `libelle_fr`, `libelle_ar?`, `mode_declenchement` (`TriggerMode`), `delai_apres_echeance_j?` (`INT`), `ordre_escalade?` (`INT`), `modele_message_code?` (`VARCHAR(60)`), `statut` (`ActiveStatus`), colonnes d'audit.

### 3.10 `PenaltyFormula` (`ref_formule_penalite`)
- `id`, `tenant_id`, `code` (`UNIQUE(tenant_id, code)`), `intitule` (`VARCHAR(120)`), `expression` (`VARCHAR(300)`), `taux_fixe_pct` (`DECIMAL(6,4)`), `plafond_pct` (`DECIMAL(5,2)` `[0..100]`), `jours_franchise` (`INT >= 0`), `modifiable_facture` (`BOOLEAN`, défaut `true`), `statut` (`ActiveStatus`), colonnes d'audit.

---

## 4. Règles Métier Détaillées par Objet Référentiel

### 4.1 Paramètres Généraux (`ref_parametre_general`)
- **Initialisation (Seed) :** Les clés système sont créées par tenant de manière idempotente (ex. `FODEC_RATE_BPS = 100`, `STAMP_DUTY_MILLIMES = 1000`, `DEFAULT_VAT_RATE = 19.00`, `DEFAULT_CURRENCY = "TND"`, `INVOICE_REMINDER_DAYS_BEFORE = 5`).
- **Restriction stricte :** Aucun endpoint de création (`POST`) ni de suppression (`DELETE`) n'est exposé. Seuls l'affichage, la recherche/filtrage et la **modification des valeurs** (`PATCH /api/referentials/parameters/{id}`) sont autorisés.
- **Validation typée :**
  - `modifiable === false` → `403 Forbidden` (`ERR-PARAM-IMMUTABLE`).
  - `INTEGER` → entier exact dans `valeur_numerique` (partie décimale `.000`).
  - `DECIMAL_MILLIMES` → nombre `>= 0` exact à 3 décimales dans `valeur_numerique`.
  - `PERCENT` → nombre dans `[0, 100]` dans `valeur_numerique`.
  - `BOOLEAN` → `"true"` ou `"false"` dans `valeur_string`.
  - `STRING` → chaîne non vide dans `valeur_string`.
  - `code` et `type_valeur` ne sont jamais modifiables via l'API.

### 4.2 Vocabulaire, Types de Vocabulaire & Hiérarchie par Association (`ref_type_vocabulaire`, `ref_vocabulaire`, `ref_vocabulaire_hierarchie`)
- **Seed idempotent des types :** `ref_type_vocabulaire` est initialisé par tenant depuis un fichier de référence versionné (`apps/commercial-service/prisma/seeds/vocabulary-types.reference.json`) contenant les types standards (ex. `TYPE_ENTITE`, `CATEGORIE_ARTICLE`, `CATEGORIE_CLIENT_TAG`, `MARQUE`, `MODELE`, `UNITE_MESURE`, `GOUVERNORAT`, `TYPE_PIECE_JOINTE`, `CANAL_VENTE`). Pour le type `TYPE_ENTITE`, le seed pré-peuple également de manière idempotente dans `ref_vocabulaire` les valeurs initiales `DIRECTION_CENTRALE`, `DIRECTION_REGIONALE`, `GOUVERNORAT`, `ZONE` et `SECTEUR` (librement modifiables ou extensibles par chaque tenant depuis l'écran **Vocabulaires**). L'exécution répétée du seed est strictement idempotente (`upsert` sur `(tenant_id, code)` et `(tenant_id, type_vocabulaire_id, code)`).
- **Création indépendante par `TypeVocabulaire` :**
  - Les vocabulaires sont créés normalement et indépendamment dans leur `TypeVocabulaire` respectif **sans renseigner de parent à la création** (aucune colonne `parent_id`).
  - Exemple illustratif (la hiérarchie étant 100 % générique entre n'importe quels types) : des valeurs `CAT1`, `CAT2`, `CAT3` créées dans un type `CATEG` (ou des marques dans `MARQUE`) et des valeurs `CAT11`, `CAT12`, `CAT21`, `CAT22` créées dans un type `SCATEG` (ou des modèles dans `MODELE`).
- **Hiérarchie récursive multi-niveaux par association (sans recréation) :**
  - Un vocabulaire père peut être associé à un ou plusieurs vocabulaires fils **déjà existants**, appartenant à **n'importe quel `TypeVocabulaire`** (le plus souvent un autre type, ex. `CAT1` associé à `CAT11` et `CAT12`, ou un élément du même type).
  - La hiérarchie est récursive **sans limite fixe de profondeur** : un fils associé (ex. `CAT11`) peut lui-même être associé à ses propres fils existants (d'un même type ou d'un autre type), et ainsi de suite.
  - Endpoints dédiés :
    - `GET /api/referentials/vocabularies/:id/children` : liste les fils directs associés au vocabulaire `:id` (incluant leur `TypeVocabulaire` et le compteur de leurs propres fils).
    - `POST /api/referentials/vocabularies/:id/children` : associe un ou plusieurs vocabulaires existants (`childIds[]`) au vocabulaire `:id`.
    - `DELETE /api/referentials/vocabularies/:id/children/:childId` : dissocie le lien dans `ref_vocabulaire_hierarchie`.
- **Intégrité, Anti-Cycle & Dissociation non destructrice :**
  - Père et fils doivent appartenir au **même `tenant_id`** (`404 Not Found` sinon).
  - Interdiction d'auto-référence (`parent_vocabulaire_id != child_vocabulaire_id`) et **contrôle anti-cycle global** sur tout le graphe du tenant (cf. section 5.2) → `400 Bad Request` (`ERR-VOC-CYCLE`).
  - Doublon de liaison `(tenant_id, parent_vocabulaire_id, child_vocabulaire_id)` → `409 Conflict` (`ERR-VOC-LINK-DUPLICATE`).
  - **Dissociation non destructrice :** dissocier un fils supprime uniquement la ligne dans `ref_vocabulaire_hierarchie` ; le vocabulaire fils reste intact dans `ref_vocabulaire`.
  - **Désactivation :** un vocabulaire possédant encore des fils actifs associés dans `ref_vocabulaire_hierarchie` ne peut être désactivé (`409 Conflict`, `ERR-VOC-HAS-ACTIVE-CHILDREN`) tant que ses fils actifs n'ont pas été dissociés ou désactivés.

### 4.3 Secteur / Zone Géographique & Direction Régionale (`ref_secteur_zone`)
- **Type d'entité 100 % dynamique via `Vocabulaire` :**
  - Aucun ENUM figé ni champ plat `gouvernorat` : un gouvernorat (ou tout autre niveau organisationnel/géographique défini par la société) est une entité à part entière dans l'arbre avec son `type_entite_id` (ex. valeur `GOUVERNORAT` du type `TYPE_ENTITE`).
  - `type_entite_id` doit impérativement référencer un enregistrement existant de `ref_vocabulaire` appartenant au **même `tenant_id`** (`404 Not Found` sinon) et rattaché au `TypeVocabulaire` de code **`TYPE_ENTITE`** (`400 Bad Request`, `ERR-SEC-INVALID-TYPE` sinon).
- **Hiérarchie récursive & Chemin matérialisé (`path`) :**
  - Arborescence libre multi-niveaux via `parent_id` avec contrôle anti-cycle obligatoire (`ERR-SEC-002`).
  - **Chemin matérialisé (`path`) basé sur les `id` (UUID immuables) :**
    - Nœud racine (`parent_id = null`) : `path = /<id>/`.
    - Nœud enfant (`parent_id != null`) : `path = <parent.path><id>/` (ex. `/<id_racine>/<id_parent>/<id_courant>/`).
    - **Recalcul atomique lors d'un déplacement :** si `parent_id` est modifié via `PATCH`, le service exécute dans une même transaction la mise à jour du `path` du nœud déplacé **ainsi que le remplacement du préfixe `path` sur tous les descendants du sous-arbre déplacé** (`WHERE tenant_id = :tenantId AND path LIKE '<old_path>%'`).
    - L'utilisation des UUID immuables dans `path` garantit l'absence totale de désynchronisation lorsqu'un `code` est modifié avant d'être référencé, tout en permettant des requêtes performantes de reporting et de périmètre RBAC par préfixe (`path LIKE '<node.path>%'`).
- **Immuabilité du code (`RG-SEC-01`) :** Dès qu'au moins un client (`ref_client.secteur_zone_id`) ou un document commercial référence le secteur, toute modification de `code` est rejetée (`409 Conflict`, `ERR-SEC-CODE-IMMUTABLE`).
- **Désactivation (`RG-SEC-02`) :** Si des clients ou secteurs fils sont rattachés, la suppression physique est interdite (`409 Conflict`, `ERR-SEC-IN-USE`) ; seule la désactivation (`statut = INACTIF`) est autorisée.

### 4.4 Catalogue des Articles (`ref_famille_article`, `ref_sous_famille_article`, `ref_article_service`)
- **Hiérarchie à 3 niveaux :** `Famille` → `Sous-Famille` (avec `parent_id` récursif optionnel au sein de la même `famille_id`) → `Article / Service`.
- **Règles Famille :**
  - `compte_produit` numérique de 6 à 12 chiffres (`^\d{6,12}$`).
  - Modification de `taux_tva_defaut` n'altère pas automatiquement les articles existants ; un endpoint explicite `POST /api/referentials/article-families/{id}/propagate-vat` permet la propagation volontaire aux articles actifs de la famille.
  - Suppression physique interdite si des sous-familles ou articles y sont rattachés (`ERR-FAM-002`).
- **Règles Sous-Famille :**
  - `famille_id` doit référencer une famille `ACTIF` du même tenant.
  - Si `parent_id` est renseigné, le parent doit appartenir à la **même `famille_id`** et passer le contrôle anti-cycle (`ERR-SFAM-CYCLE`).
  - `remise_max_pct` (si renseigné) dans `[0, 100]` gouverne le seuil de dérogation hiérarchique en vente.
  - Changement de `famille_id` interdit si la sous-famille possède des sous-familles filles ou des articles rattachés (`409 Conflict`).
- **Règles Article / Service :**
  - Cohérence stricte : `sous_famille.famille_id === article.famille_id` (`ERR-ART-FAMILY-MISMATCH`).
  - `prix_unitaire_ht >= 0` en millimes (3 décimales exactes). La modification du prix standard n'affecte jamais les documents existants (snapshot ligne).
  - `prix_verrouille_facture = true` par défaut : en facturation, le champ prix unitaire HT est verrouillé en lecture seule.
  - `elements_lies_ids[]` : chaque UUID doit exister dans `ref_article_service` du même tenant et ne peut contenir `article.id` lui-même.
  - Statuts `ACTIF`, `INACTIF`, `OBSOLETE`. Suppression physique interdite si référencé dans une fiche tarif ou un document commercial.

### 4.5 Catégorie Client & Profil de Risque (`ref_categorie_client`)
- Quatre niveaux de risque normatifs : `SOLVABLE`, `MOYENNEMENT_SOLVABLE`, `A_RISQUE`, `PONCTUEL`.
- `encours_defaut_tnd >= 0` (millimes), `delai_alerte_contentieux_j >= 1`, `remise_max_pct ∈ [0, 100]`.
- `scenario_relance_id`, si renseigné, doit référencer une entrée `ref_motif_action` du même tenant avec `categorie_usage = ACTION_RECOUVREMENT`.
- La modification de `encours_defaut_tnd` s'applique uniquement aux nouveaux clients (pas de surcharge silencieuse des clients existants).
- Suppression physique interdite si au moins un client ou une fiche tarif référence la catégorie (`409 Conflict`).

### 4.6 Client (`ref_client`)
- **Format Matricule Fiscal Tunisien (MF) / CIN :**
  - Si `type_client IN (MORALE, ADMINISTRATION_PUBLIQUE)` : regex canonique **`^[0-9]{7}[A-Z]?/[A-Z]/[A-Z]/[0-9]{3}$`** (couvrant à la fois `1234567/A/M/000` et `1245789A/A/M/000`).
  - Si `type_client = PHYSIQUE` : CIN tunisienne **`^[0-9]{8}$`** ou format MF ci-dessus.
  - **Unicité MF :** Un seul client au statut `!= INACTIF` par `(tenant_id, matricule_fiscal)` (`409 Conflict`, `ERR-CLI-001`).
- **Pré-remplissage à la création :** Si `niveau_risque` ou `encours_autorise_tnd` sont omis, ils héritent respectivement de `categorie_client.niveau_risque` et `categorie_client.encours_defaut_tnd`.
- **Encours consommé (`RG-CLI-03`) :** `encours_consomme_tnd` est **strictement en lecture seule** (calculé par le moteur commercial : commandes ouvertes non facturées TTC + reliquats factures non réglées TTC). Toute valeur envoyée dans le body d'un `POST`/`PATCH` est rejetée ou ignorée.
- **Suspension / Exonération TVA (alignement `@repo/fiscal-tn`) :**
  - Si `exonere_tva = true`, `vat_suspension_cert_number` (non vide), `vat_suspension_valid_from` et `vat_suspension_valid_until` (`valid_until >= valid_from`) sont obligatoires (`ERR-CLI-VAT-SUSPENSION`).
  - `fodec_exempt` et `stamp_duty_exempt` sont indépendants de `exonere_tva` (conformément à [tn-tax-engine.md](../../../02-domain-rules/tn-tax-engine.md)).
- **Protection des statuts Recouvrement / Contentieux :**
  - Le CRUD client (`PATCH /api/referentials/customers/{id}` et `PATCH .../status`) n'autorise que les transitions entre `ACTIF` et `INACTIF`.
  - Toute tentative via CRUD de poser `BLOQUE_RECOUVREMENT` / `CONTENTIEUX` ou de modifier le statut d'un client actuellement `BLOQUE_RECOUVREMENT` / `CONTENTIEUX` est rejetée (`403 Forbidden` / `409 Conflict`, `ERR-CLI-STATUS-WORKFLOW-ONLY`).

### 4.7 Fiche Tarifs & Grilles de Remises (`ref_fiche_tarif`, `ref_fiche_tarif_ligne`)
- **Cohérence de portée (`portee`) :**
  - `GLOBAL` → `client_id = null` et `categorie_client_id = null`.
  - `CATEGORIE_CLIENT` → `categorie_client_id` obligatoire, `client_id = null`.
  - `CLIENT` ou `CONTRAT` → `client_id` obligatoire, `categorie_client_id = null`.
- **Validité & Paliers :**
  - `date_fin >= date_debut` obligatoire ; `devise = 'TND'` en V1.
  - Pour chaque ligne : `qte_min > 0`, `qte_max >= qte_min`, `prix_unitaire_ht >= 0` (millimes), `taux_remise_pct ∈ [0, 100]`.
  - **Non-chevauchement obligatoire (`ERR-TAR-001`) :** Pour un même `article_id` au sein d'une fiche tarif, deux intervalles fermés `[qte_min_1, qte_max_1]` et `[qte_min_2, qte_max_2]` se chevauchent dès que `qte_min_1 <= qte_max_2 && qte_min_2 <= qte_max_1`. Toute fiche contenant un chevauchement est rejetée (`400 Bad Request`, `ERR-TAR-001`).
- **Activation & Duplication :**
  - `POST /api/referentials/price-lists/{id}/activate` exige au moins 1 ligne tarifaire (`ERR-TAR-EMPTY`) et vérifie le non-chevauchement.
  - `POST /api/referentials/price-lists/{id}/duplicate` clone en `BROUILLON` avec nouveau `code`, nouvelles `date_debut`/`date_fin` et une option `revision_pct` appliquée sur `prix_unitaire_ht` avec arrondi **Half-Up au millime**.
- **Priorité de résolution tarifaire (`RG-TAR-01` — `POST /api/referentials/price-lists/resolve`) :**
  1. Convention spécifique active *(quand disponible en cycle ventes)*
  2. Convention cadre active *(quand disponible en cycle ventes)*
  3. Fiche tarif `ACTIVE` de portée `CLIENT` (ou `CONTRAT`) couvrant `date` et le palier `[qte_min, qte_max]`
  4. Fiche tarif `ACTIVE` de portée `CATEGORIE_CLIENT` du client
  5. Fiche tarif `ACTIVE` de portée `GLOBAL`
  6. Prix standard `ref_article_service.prix_unitaire_ht` (remise `0 %`).

### 4.8 Modalité & Condition de Paiement (`ref_modalite_paiement`)
- **Validation des tranches (`ERR-MOD-001`) :**
  - `nb_jours >= 0`, `nb_echeances >= 1`.
  - `tranches_json.length === nb_echeances`.
  - Chaque tranche possède `pct > 0` (jusqu'à 2 décimales) et `jours >= 0` (entier).
  - La somme exacte en centièmes (`BigInt` / entiers en basis points) de `tranches_json[].pct` doit valoir exactement **`100.00` %** (`10_000` bp), sinon rejet `400 Bad Request` (`ERR-MOD-001`).
- **Calcul déterministe d'échéance (`RG-MOD-01`) :**
  - Pour chaque tranche : `date_base + tranche.jours` (en date ISO calendaire UTC), puis si `fin_de_mois === true`, alignement sur le dernier jour exact du mois résultant (gestion exacte des années bissextiles, ex. `29/02/2028` vs `28/02/2026`).
- `taux_rs_defaut` : taux indicatif de Retenue à la Source (`[0..100]`), informatif en V1 (calcul légal RS/TEJ en V2).

### 4.9 Référentiel des Motifs & Scénarios de Relance (`ref_motif_action`)
- **Articulation avec `Vocabulaire` :** `ref_vocabulaire` gère les nomenclatures hiérarchiques génériques (marques, modèles, unités, tags). `ref_motif_action` est l'extension dédiée aux motifs métier et étapes de recouvrement qui portent des attributs de workflow (`categorie_usage`, `mode_declenchement`, `delai_apres_echeance_j`, `ordre_escalade`, `modele_message_code`).
- **Règles d'escalade (`ERR-MOT-001`) :**
  - Si `categorie_usage === 'ACTION_RECOUVREMENT'` et `mode_declenchement === 'AUTOMATIQUE'` : `delai_apres_echeance_j >= 1` et `ordre_escalade >= 1` sont obligatoires.
  - Deux entrées actives de catégorie `ACTION_RECOUVREMENT` en mode `AUTOMATIQUE` au sein du même `tenant_id` ne peuvent pas partager le même `ordre_escalade` (`409 Conflict`, `ERR-MOT-001`).

### 4.10 Formule de Pénalité de Retard (`ref_formule_penalite`)
- **Parseur AST sécurisé (`RG-PEN-01`) :**
  - **Interdiction absolue** de `eval()`, `new Function()`, `vm` ou exécution dynamique de code JavaScript.
  - Grammaire stricte évaluée par un analyseur lexical + parseur récursif descendant (AST) dédié :
    - **Variables autorisées (whitelist stricte) :** `MONTANT_HT`, `MONTANT_TTC`, `NB_JOURS_RETARD`, `TAUX_FIXE`, `PLAFOND_PCT`.
    - **Fonctions autorisées :** `MIN(a, b)`, `MAX(a, b)`, `ROUND(x)`.
    - **Opérateurs autorisés :** `+`, `-`, `*`, `/`, parenthèses `(...)`, nombres décimaux positifs.
    - Toute autre variable, fonction ou caractère déclenche `400 Bad Request` (`ERR-PEN-001`).
- **Franchise, Plafond & Division par zéro :**
  - Avant évaluation, `NB_JOURS_RETARD_EFFECTIF = MAX(0, NB_JOURS_RETARD - jours_franchise)`.
  - Toute division par zéro détectée lors de la simulation ou de l'évaluation déclenche `400 Bad Request` (`ERR-PEN-DIV-ZERO`).
  - Le résultat final est arrondi **Half-Up au millime** (`>= 0`).
- **Simulateur (`POST /api/referentials/penalty-formulas/simulate`) :** Permet de tester une expression (existante ou en cours d'édition) avec des valeurs d'essai (`montant_ht_tnd`, `montant_ttc_tnd`, `nb_jours_retard`, `taux_fixe_pct`, `plafond_pct`, `jours_franchise`) en `< 10 ms`.
- **Surcharge en facturation (`RG-PEN-02`) :** `modifiable_facture = true` autorise la surcharge manuelle du montant calculé avant validation de facture, avec trace obligatoire dans le journal d'audit.

---

## 5. Algorithme Anti-Cycle & Catalogue des Codes d'Erreur

### 5.1 Algorithme Anti-Cycle Mono-Parent (`SectorZone`, `ArticleSubFamily`)
Exécuté dans `<module>.service.ts` avant toute création ou mise à jour modifiant `parent_id` :
1. Si `parent_id === null` → valide (nœud racine).
2. Si `entityId && parent_id === entityId` → rejet `400` (auto-référence).
3. Charger `current = parent` avec filtre strict `{ id: parent_id, tenant_id }` (et contrainte de périmètre : même `famille_id` pour `ArticleSubFamily`). Si absent → `404 Not Found`.
4. Initialiser `visited = new Set([entityId])`, `depth = 1`.
5. Tant que `current.parent_id !== null` :
   - Si `visited.has(current.parent_id)` → rejet `400 Bad Request` (cycle détecté).
   - `visited.add(current.parent_id)`, `depth += 1`.
   - Si `depth > 10` → rejet `400 Bad Request` (`ERR-TREE-MAX-DEPTH`).
   - Charger l'ancêtre suivant filtré par `tenant_id`.

### 5.2 Algorithme Anti-Cycle sur Graphe (`Vocabulaire` via `ref_vocabulaire_hierarchie`)
Exécuté dans `vocabularies.service.ts` avant toute association `POST /api/referentials/vocabularies/:id/children` (`parentId`, `childIds[]`) :
1. Dédupliquer `childIds[]` et vérifier que `parentId` ainsi que chaque `childId` existent dans `ref_vocabulaire` pour `tenant_id`. Si le père ou un fils est absent ou appartient à un autre tenant → `404 Not Found` (sans fuite d'existence).
2. Si un `childId === parentId` → rejet `400 Bad Request` (`ERR-VOC-CYCLE`, auto-référence interdite).
3. Charger les arêtes existantes `{ parent_vocabulaire_id, child_vocabulaire_id }` du tenant depuis `ref_vocabulaire_hierarchie`.
4. Si une arête `(parentId, childId)` existe déjà → rejet `409 Conflict` (`ERR-VOC-LINK-DUPLICATE`).
5. Construire la liste d'adjacence orientée du graphe du tenant (`node -> children[]`) et lancer un parcours **BFS/DFS** depuis chaque `childId` candidat :
   - Si `parentId` est atteignable depuis `childId` (ex. `A -> B -> C` et tentative d'associer `A` comme fils de `C`) → rejet `400 Bad Request` (`ERR-VOC-CYCLE`).
   - Aucune limite fixe de profondeur n'est imposée sur la hiérarchie des vocabulaires.

### 5.3 Codes d'Erreur Métier Normatifs
| Code | HTTP | Contexte |
| :--- | :-: | :--- |
| `ERR-PARAM-IMMUTABLE` | `403` | Tentative de modification d'un paramètre général avec `modifiable = false` |
| `ERR-VOC-DUPLICATE` | `409` | Code vocabulaire déjà existant dans le même `TypeVocabulaire` du tenant |
| `ERR-VOC-CYCLE` | `400` | Auto-référence ou cycle détecté dans le graphe `ref_vocabulaire_hierarchie` du tenant |
| `ERR-VOC-LINK-DUPLICATE` | `409` | Association `(parent_vocabulaire_id, child_vocabulaire_id)` déjà existante dans le tenant |
| `ERR-VOC-HAS-ACTIVE-CHILDREN` | `409` | Tentative de désactivation d'un vocabulaire ayant des fils actifs associés |
| `ERR-SEC-001` | `409` | Code secteur déjà existant dans le tenant |
| `ERR-SEC-002` | `400` | Référence circulaire sur `ref_secteur_zone.parent_id` |
| `ERR-SEC-INVALID-TYPE` | `400` | `type_entite_id` n'appartient pas au `TypeVocabulaire` `TYPE_ENTITE` du tenant |
| `ERR-SEC-CODE-IMMUTABLE` | `409` | Modification de `code` sur un secteur déjà référencé |
| `ERR-FAM-002` | `409` | Suppression/désactivation bloquée sur famille liée à des éléments actifs |
| `ERR-SFAM-CYCLE` | `400` | Référence circulaire sur `ref_sous_famille_article.parent_id` |
| `ERR-ART-FAMILY-MISMATCH` | `400` | `sous_famille_id` n'appartient pas à `famille_id` |
| `ERR-CLI-001` | `409` | Matricule fiscal déjà utilisé par un client actif dans le tenant |
| `ERR-CLI-VAT-SUSPENSION` | `400` | Données d'attestation de suspension TVA incomplètes ou dates invalides |
| `ERR-CLI-STATUS-WORKFLOW-ONLY` | `403` | Tentative CRUD de poser ou lever `BLOQUE_RECOUVREMENT` / `CONTENTIEUX` |
| `ERR-TAR-001` | `400` | Chevauchement de paliers `[qte_min, qte_max]` pour un même article |
| `ERR-TAR-EMPTY` | `400` | Tentative d'activation d'une fiche tarif sans aucune ligne |
| `ERR-MOD-001` | `400` | Somme des pourcentages de `tranches_json` différente de `100.00 %` |
| `ERR-MOT-001` | `409` | Ordre d'escalade dupliqué sur `ACTION_RECOUVREMENT` automatique |
| `ERR-PEN-001` | `400` | Syntaxe AST invalide, fonction ou variable non autorisée |
| `ERR-PEN-DIV-ZERO` | `400` | Division par zéro détectée lors de l'évaluation d'une formule |
| `ERR-CONCURRENCY-CONFLICT` | `409` | `version_lock` obsolète lors d'un `PATCH` |

---

## 6. Permissions RBAC & Audit Asynchrone Kafka

### 6.1 Extension du Catalogue Global `Permission` (`apps/auth-service`)
Module `REFERENTIALS` (en complément des permissions existantes `menu:referentials`, `customers:manage`, `products:manage`, `taxes:manage`) :

| Code Permission | Type | Module | Clé i18n (`label_key`) | Portée |
| :--- | :---: | :--- | :--- | :--- |
| `menu:referentials` *(existant)* | `MENU` | `REFERENTIALS` | `permissions.referentials.menuReferentials` | Accès au menu Paramétrage & Référentiels |
| `referentials:read` | `ACTION` | `REFERENTIALS` | `permissions.referentials.read` | Consultation / listes déroulantes transversales |
| `parameters:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.parametersManage` | Édition des valeurs des Paramètres Généraux |
| `vocabularies:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.vocabulariesManage` | CRUD Vocabulaires |
| `sectors:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.sectorsManage` | CRUD Secteurs / Zones / Directions Régionales |
| `products:manage` *(existant)* | `ACTION` | `REFERENTIALS` | `permissions.referentials.productsManage` | CRUD Familles, Sous-Familles, Articles/Services |
| `customers:manage` *(existant)* | `ACTION` | `REFERENTIALS` | `permissions.referentials.customersManage` | CRUD Catégories Clients & Clients |
| `price_lists:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.priceListsManage` | CRUD & Activation Fiches Tarifs |
| `payment_terms:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.paymentTermsManage` | CRUD Modalités de Paiement |
| `reasons_dunning:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.reasonsDunningManage` | CRUD Motifs & Scénarios de Relance |
| `penalty_formulas:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.penaltyFormulasManage` | CRUD & Simulation Formules de Pénalité |

- **Règle d'accès en lecture (`GET`) :** Accessible si l'utilisateur possède `referentials:read` **ou** la permission `*:manage` du sous-domaine concerné.
- **Règle d'accès en écriture (`POST`, `PATCH`) :** Requiert exclusivement la permission `*:manage` du sous-domaine concerné (vérifiée côté `api-gateway` via Redis RBAC).

### 6.2 Événements Kafka (`commercial.events` → `audit-service`)
Chaque mutation persistée dans `commercial-service` publie un événement conforme à [kafka-events.yaml](../../../04-contracts/kafka-events.yaml) et `@repo/events` :
- `commercial.referential.created`
- `commercial.referential.updated`
- `commercial.referential.status_changed`
- `commercial.referential.vocabulary_children_linked`
- `commercial.referential.vocabulary_child_unlinked`

Payload normatif : `entity_type` (ex. `GENERAL_PARAMETER`, `VOCABULARY`, `SECTOR_ZONE`, `ARTICLE_FAMILY`, `ARTICLE_SUBFAMILY`, `ARTICLE_SERVICE`, `CUSTOMER_CATEGORY`, `CUSTOMER`, `PRICE_LIST`, `PAYMENT_TERM`, `REASON_ACTION`, `PENALTY_FORMULA`), `entity_id` (`UUID`), `code` (`string`), `previous_status?`, `new_status?`, `changed_fields[]`.  
`audit-service` consomme `commercial.events` de manière asynchrone et idempotente (`UNIQUE(event_id)`). Aucun appel HTTP synchrone vers `audit-service`.

---

## 7. Spécification des Écrans Front ERP (`apps/erp-web`)

Tous les écrans respectent strictement [06-ui-i18n-theming.md](../../../../.agent/rules/06-ui-i18n-theming.md) et [design-system.md](../../../01-architecture/design-system.md) :
- Zéro texte en dur (namespace i18n `referentials`, `fiscal`, `common`, `errors` — FR & AR complet).
- Propriétés logiques Tailwind exclusives (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`), icônes directionnelles `rtl:rotate-180`.
- Encapsulation `dir="ltr"` + `tabular-nums` sur tous les codes, montants TND (3 décimales), taux, MF, RNE, emails et téléphones.
- Tokens sémantiques Clair / Sombre exclusivement + 4 états UI obligatoires (*Loading Skeleton*, *Empty State*, *Error State + Réessayer*, *Success*).
- Protection UX par `<Can permission="..." / anyOf={[...]}>` (en complément du contrôle serveur `api-gateway`).
- **Rattachement Sidebar — Menu parent « Paramétrage »** (FR : *Paramétrage* / AR : *الإعدادات*, conformément à [design-system.md](../../../01-architecture/design-system.md#41-arborescence-de-navigation-de-la-sidebar-appserp-web)) :
  - Tous les écrans référentiels ci-dessous sont regroupés dans le menu parent accordéon dépliable **« Paramétrage »** :
    - **Actifs dès le premier lot :** **Paramètres Généraux** (`/referentials/parameters`) et **Vocabulaires** (`/referentials/vocabularies`).
    - **Prêts à accueillir les lots suivants :** Secteurs/Zones (`/referentials/sectors`), Catalogue Articles (`/referentials/catalog`), Catégories Clients (`/referentials/customer-categories`), Clients (`/referentials/customers`), Fiches Tarifs (`/referentials/price-lists`), Modalités de paiement (`/referentials/payment-terms`), Motifs/Relances (`/referentials/reasons-dunning`), Formules de pénalité (`/referentials/penalty-formulas`).
  - **Visibilité RBAC :** Le menu parent « Paramétrage » n'est affiché dans la sidebar que si l'utilisateur dispose d'au moins une permission donnant accès à l'un de ses sous-éléments actifs (`referentials:read` ou une permission `*:manage` correspondante).
  - **Ouverture automatique (Deep-link) :** Une navigation directe vers une URL enfant (ex. `/referentials/vocabularies`, `/referentials/parameters`, ...) déplie automatiquement le menu parent « Paramétrage » et met en surbrillance l'entrée active (`aria-current="page"`).
  - **RTL & Thème :** Chevrons directionnels conformes RTL, indentation logique (`ps-*`/`ms-*`/`border-s`) et tokens sémantiques Clair/Sombre.

### 7.1 Écran Paramètres Généraux (`/referentials/parameters`)
- Sous-élément du menu parent **« Paramétrage »**, accessible si `<Can anyOf={["referentials:read", "parameters:manage"]}>`.
- DataTable `@tanstack/react-table` avec recherche plein texte et filtre par `type_valeur`.
- **Édition de valeur uniquement :** bouton « Modifier la valeur » ouvrant un `Sheet` ou une édition contrôlée selon `type_valeur` (désactivé si `modifiable = false`). **Aucun bouton de création ni de suppression.**

### 7.2 Écran Vocabulaires (`/referentials/vocabularies`)
- Sous-élément du menu parent **« Paramétrage »**, accessible si `<Can anyOf={["referentials:read", "vocabularies:manage"]}>`.
- **En-tête :** dropdown sélecteur de `TypeVocabulaire` (alimenté par `GET /api/referentials/vocabulary-types`), accompagné d'une recherche texte et d'un filtre statut.
- **Tableau CRUD du type sélectionné :** affiche les vocabulaires de ce type avec création indépendante (`+ Nouveau`, **sans champ parent**), modification (`Modifier`), activation/désactivation (`Activer/Désactiver`), et indicateur du nombre de fils associés (`children_count` en `tabular-nums`).
- **Bouton « Gérer les fils / Hiérarchie » sur chaque ligne :** ouvre un **écran / panneau dédié aux fils du vocabulaire sélectionné** (ex. `CAT1`) :
  - **Fil d'Ariane (Breadcrumb) récursif :** affiche le chemin courant (`CAT1 > CAT11 > ...`, chevrons `rtl:rotate-180`) permettant de descendre sans limite fixe de profondeur et de remonter directement vers n'importe quel ancêtre.
  - **Liste des fils actuellement associés :** affiche pour chaque fils son `TypeVocabulaire` (badge), son `code` (`dir="ltr" tabular-nums`), son libellé FR/AR, son statut, un bouton **« Voir ses fils »** (navigation descendante vers les fils de ce fils) et un bouton **« Dissocier »** (supprime uniquement le lien dans `ref_vocabulaire_hierarchie`, sans supprimer le vocabulaire).
  - **Zone d'association de fils existants (sans formulaire de recréation) :** dropdown de filtre par `TypeVocabulaire` (ex. `SCATEG`, `MODELE`, ou tout autre type), champ de recherche texte, sélection multiple (cases à cocher) des vocabulaires existants disponibles (excluant le père lui-même et les fils déjà associés) + bouton **« Associer »** (`POST /api/referentials/vocabularies/:id/children`). Les erreurs métier (ex. `ERR-VOC-CYCLE`, `ERR-VOC-LINK-DUPLICATE`) sont affichées clairement en FR/AR.

### 7.3 Écran Secteurs & Directions Régionales (`/referentials/sectors`)
- Sous-élément du menu parent **« Paramétrage »**, accessible si `<Can anyOf={["referentials:read", "sectors:manage"]}>`.
- Layout maître-détail en deux volets logiques (`start` / `end`) :
  - **Volet `start` :** **TreeView** hiérarchique extensible (ex. `Direction Centrale → Direction Régionale → Gouvernorat → Zone → Secteur`, selon les types définis dans `TYPE_ENTITE`) avec uniquement **3 filtres au-dessus du TreeView** : recherche texte, filtre dynamique **Type d'entité** (alimenté par les vocabulaires de code `TYPE_ENTITE`) et filtre **Statut** (`ACTIF` / `INACTIF`), plus badges dynamiques du type d'entité sur chaque nœud. *(Aucun filtre ni champ plat `Gouvernorat`.)*
  - **Volet `end` :** Panneau de détails complet du nœud sélectionné (création racine, ajout d'enfant direct, édition `code`, `libelle_fr/ar`, sélecteur dynamique `type_entite_id` filtré sur `TYPE_ENTITE`, rattachement/déplacement `parent_id`, `responsable_user_id`, `description`, activation/désactivation).

### 7.4 Écran Unique « Catalogue des Articles » (`/referentials/catalog`)
- Layout maître-détail en deux volets logiques (`start` / `end`) :
  - **Volet `start` :** **TreeView** arborescent unique affichant `Famille → Sous-Famille (récursive) → Article / Service` avec icônes distinctes par type de nœud, recherche et filtres statut.
  - **Volet `end` — 3 panneaux de détails strictement séparés selon le nœud sélectionné :**
    1. **Panneau Détails Famille :** `code`, `libelle_fr/ar`, `nature`, `taux_tva_defaut`, `fodec_applicable_defaut`, `compte_produit`, `axe_analytique_code`, action « Propager la TVA aux articles actifs », bouton « + Nouvelle Sous-Famille ».
    2. **Panneau Détails Sous-Famille :** `code`, `famille_id`, `parent_id` (sous-famille parente), `libelle_fr/ar`, `remise_max_pct`, `description`, boutons « + Sous-Famille fille » et « + Nouvel Article ».
    3. **Panneau Détails Article / Service :** `code`, `type_article`, `designation_fr/ar`, `famille_id`, `sous_famille_id` (filtré en cascade), `unite_mesure`, `prix_unitaire_ht` (`dir="ltr" tabular-nums`), `vat_code`, `taux_tva`, `fodec_applicable`, switch `prix_verrouille_facture`, sélecteur multi-valeurs `elements_lies_ids`, statut (`ACTIF` / `INACTIF` / `OBSOLETE`).

### 7.5 Écrans Complémentaires (CRUD 05 à 10)
- **Catégories Clients (`/referentials/customer-categories`) :** Table + `Sheet` avec badges de risque sémantiques (`SOLVABLE` Emerald, `MOYENNEMENT_SOLVABLE` Sky, `A_RISQUE` Amber, `PONCTUEL` Secondary).
- **Clients (`/referentials/customers`) :** DataTable multicritères + fiche détaillée structurée en onglets (*Identité & Fiscalité / Suspension TVA*, *Paramètres Financiers & Encours*, *Contacts*). `encours_consomme_tnd` affiché en lecture seule (`dir="ltr" tabular-nums`) ; badge verrouillé si `BLOQUE_RECOUVREMENT` ou `CONTENTIEUX`.
- **Fiches Tarifs (`/referentials/price-lists`) :** Vue maître-détail (En-tête + grille éditable de paliers `[qte_min, qte_max]`, prix HT, remise %), validation instantanée anti-chevauchement, actions *Activer*, *Archiver* et *Dupliquer (avec révision %)*.
- **Modalités de Paiement (`/referentials/payment-terms`) :** Table + éditeur de tranches affichant la somme dynamique en temps réel (vert si `= 100,00 %`, rose bloquant sinon).
- **Motifs & Scénarios de Relance (`/referentials/reasons-dunning`) :** Filtre par `categorie_usage` en tête + tableau CRUD avec affichage conditionnel des champs d'escalade (`mode_declenchement`, `delai_apres_echeance_j`, `ordre_escalade`, `modele_message_code`) pour `ACTION_RECOUVREMENT`.
- **Formules de Pénalité (`/referentials/penalty-formulas`) :** Table + éditeur d'expression affichant la whitelist cliquable des variables/fonctions + **panneau Simulateur temps réel** appelant `POST /api/referentials/penalty-formulas/simulate` avec affichage du résultat en TND (`dir="ltr" tabular-nums`).
