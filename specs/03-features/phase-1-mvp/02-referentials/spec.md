# Spécification Fonctionnelle & Technique — 02 : Paramétrage Métier & Référentiels

- **Phase :** Phase 1 (MVP — Itération 5A)
- **Services impactés :** `apps/api-gateway`, `apps/auth-service` (catalogue `Permission`), `apps/commercial-service` (`commercial_db`), `apps/audit-service` (`audit_db`), `apps/erp-web`
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml), [test-vectors-fiscal.json](../../../04-contracts/test-vectors-fiscal.json)
- **Références architecture & métier :** [multi-tenant-isolation.md](../../../01-architecture/multi-tenant-isolation.md), [auth-security.md](../../../01-architecture/auth-security.md), [ui-i18n-theming.md](../../../01-architecture/ui-i18n-theming.md), [design-system.md](../../../01-architecture/design-system.md), [tn-tax-engine.md](../../../02-domain-rules/tn-tax-engine.md), [glossary-tn.md](../../../00-constitution/glossary-tn.md)

---

## 1. Objectif & Architecture Modulaire

Fournir l'ensemble du socle de **Paramétrage Métier et Référentiels** multi-tenant nécessaire au cycle commercial tunisien (`Devis → BL → Facture → Avoir`, tarification, échéanciers, recouvrement et pénalités de retard).

Conformément à la règle [01-stack-conventions.md](../../../../.agent/rules/01-stack-conventions.md), `apps/commercial-service` implémente strictement **14 modules métier** côté Référentiels & Cockpit Client dans `src/modules/<module>/`, chacun découpé en **5 fichiers aux responsabilités inviolables** (`<module>.schema.ts`, `<module>.route.ts`, `<module>.controller.ts`, `<module>.service.ts`, `<module>.repository.ts`), complétés par les helpers purs `src/lib/customer-receivables.ts` (mutualisable) et `src/lib/client-statement-pdf.ts` :

| # | Module (`apps/commercial-service/src/modules/`) | Tables `commercial_db` |
| :-: | :--- | :--- |
| 1 | `system-parameters` | `ref_parametre_general` |
| 2 | `vocabularies` | `ref_type_vocabulaire`, `ref_vocabulaire`, `ref_vocabulaire_hierarchie` |
| 3 | `sectors` | `ref_secteur_zone` |
| 4 | `vat-rates` | `ref_tva` |
| 5 | `catalog` | `ref_famille_article`, `ref_sous_famille_article`, `ref_article_service`, `ref_article_caracteristique` |
| 6 | `pricing` | `ref_tarification`, `ref_tarification_periode` |
| 7 | `customer-categories` | `ref_categorie_client` |
| 8 | `customers` | `ref_client` |
| 9 | `price-lists` | `ref_fiche_tarif`, `ref_fiche_tarif_ligne` |
| 10 | `payment-terms` | `ref_modalite_paiement` |
| 11 | `reasons-dunning` | `ref_motif_action` |
| 12 | `penalty-formulas` | `ref_formule_penalite` |
| 13 | `characteristic-profiles` | `ref_profil_caracteristique`, `ref_profil_caracteristique_ligne` |
| 14 | `client-360` | Agrégation lecture seule multi-tables (`ref_client`, `com_devis`, `com_commande`, `com_bon_livraison`, `com_facture`, `com_facture_echeancier`, `com_avoir`, `com_reglement`, `com_lettrage`, `com_regularisation_impaye`, `com_certificat_rs`, `com_bordereau_remise`) |

---

## 2. Règles Transversales Inviolables

### 2.1 Isolation Multi-Tenant Stricte
- Chaque table référentielle possède une colonne `tenant_id` (`UUID`, `NOT NULL`) en tête des contraintes d'unicité et des index composites.
- `tenant_id` et `user_id` sont lus **exclusivement** depuis les headers internes `x-tenant-id` et `x-user-id` injectés par `apps/api-gateway`. Tout `tenant_id` envoyé dans le body ou les query params est ignoré/rejeté.
- Toute référence étrangère (`parent_id`, `parent_sous_famille_id`, `parent_vocabulaire_id`, `child_vocabulaire_id`, `type_entite_id`, `nature_id`, `tva_defaut_id`, `type_article_id`, `marque_id`, `modele_id`, `unite_id`, `type_entite_indexation_id`, `famille_id`, `sous_famille_id`, `tarification_id`, `tva_id`, `categorie_client_id`, `secteur_zone_id`, `modalite_paiement_id`, `scenario_relance_id`, `article_id`, `client_id`, `profil_id`, `type_caracteristique_id`, `type_vocabulaire_id`, `valeur_vocabulaire_id`, `elements_lies_ids[]`) doit impérativement appartenir au **même `tenant_id`** que l'entité en cours de création/modification. Toute référence cross-tenant retourne `404 Not Found` (sans fuite d'existence).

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
- Les attributs fiscaux résolus lors d'un calcul documentaire proviennent de la période tarifaire active (`ref_tarification_periode.prix_unitaire_ht`, `ref_tva.code`, `ref_tva.taux`), de l'article (`ref_article_service.soumis_fodec`) et du client (`exonere_tva`, `fodec_exempt`, `stamp_duty_exempt`, `vat_suspension_cert_number`, `vat_suspension_po_ref`, `vat_suspension_valid_from`, `vat_suspension_valid_until`), mappant directement les entrées de `calculateDocumentTotals` dans [tn-tax-engine.md](../../../02-domain-rules/tn-tax-engine.md).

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

### 3.5 Référentiel TVA : `VatRate` (`ref_tva`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé |
| `code` | `VARCHAR(20)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,20}$`, unique sur `(tenant_id, code)` |
| `taux` | `DECIMAL(5,2)` | `NOT NULL`, `[0.00..100.00]` (taux standards TN : `0.00`, `7.00`, `13.00`, `19.00`) |
| `libelle` | `VARCHAR(120)` | `NOT NULL` (libellé FR) |
| `libelle_ar` | `VARCHAR(120)` | Nullable (libellé AR) |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

### 3.6 Catalogue Articles : `ArticleFamily`, `ArticleSubFamily`, `ArticleService`

#### `ArticleFamily` (`ref_famille_article`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, nature_id)` et `(tenant_id, tva_defaut_id)` |
| `code` | `VARCHAR(20)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,20}$`, unique sur `(tenant_id, code)` |
| `libelle_fr` / `libelle_ar` | `VARCHAR(120)` | `libelle_fr` `NOT NULL`, `libelle_ar` nullable |
| `nature_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — doit appartenir au `TypeVocabulaire` de code **`NATURE_FAMILLE`** du même `tenant_id` |
| `tva_defaut_id` | `UUID` | `NOT NULL`, FK → `ref_tva(id)` (`ON DELETE RESTRICT`) — TVA active du même `tenant_id` |
| `compte_produit` | `VARCHAR(20)` | `NOT NULL`, numérique 6 à 12 chiffres (`^\d{6,12}$`, ex. `706100`) |
| `axe_analytique_code` | `VARCHAR(30)` | Nullable |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

#### `ArticleSubFamily` (`ref_sous_famille_article`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, famille_id)`, `(tenant_id, parent_sous_famille_id)` et `(tenant_id, path)` |
| `code` | `VARCHAR(20)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,20}$`, unique sur `(tenant_id, code)` |
| `famille_id` | `UUID` | `NOT NULL`, FK → `ref_famille_article(id)` (`ON DELETE RESTRICT`) |
| `parent_sous_famille_id` | `UUID` | Nullable, FK récursive → `ref_sous_famille_article(id)` (`ON DELETE RESTRICT`, même `famille_id`) |
| `path` | `VARCHAR(1024)` | `NOT NULL`, indexé — chemin matérialisé UUID (`/<id_racine>/.../<id>/`), maintenu atomiquement côté service |
| `libelle_fr` / `libelle_ar` | `VARCHAR(120)` | `libelle_fr` `NOT NULL` |
| `remise_max_pct` | `DECIMAL(5,2)` | Nullable, `[0.00..100.00]` |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| `description` | `TEXT` | Nullable |
| Audit | Colonnes standard | Obligatoires |

#### `ArticleService` (`ref_article_service`)
*(Les prix unitaires HT et taux de TVA ne sont plus stockés sur la fiche article : ils sont gérés exclusivement dans le module **Tarification** via `ref_tarification` et `ref_tarification_periode`.)*

| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, famille_id)`, `(tenant_id, sous_famille_id)`, `(tenant_id, type_article_id)`, `(tenant_id, marque_id)`, `(tenant_id, modele_id)`, `(tenant_id, unite_id)`, `(tenant_id, type_entite_indexation_id)` |
| `code` | `VARCHAR(30)` | `NOT NULL`, normalisé `UPPER`, regex `^[A-Z0-9_-]{2,30}$`, unique sur `(tenant_id, code)` |
| `type_article_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — doit appartenir au `TypeVocabulaire` de code **`TYPE_ARTICLE`** du même `tenant_id` |
| `marque_id` | `UUID` | Nullable, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — si renseigné, doit appartenir au `TypeVocabulaire` **`MARQUE`** du même `tenant_id` et respecter la hiérarchie `TYPE_ARTICLE → MARQUE` dans `ref_vocabulaire_hierarchie` |
| `modele_id` | `UUID` | Nullable, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — si renseigné, `marque_id` est obligatoire, doit appartenir au `TypeVocabulaire` **`MODELE`** du même `tenant_id` et être lié comme enfant de `marque_id` dans `ref_vocabulaire_hierarchie` |
| `designation_fr` / `designation_ar` | `VARCHAR(200)` | `designation_fr` `NOT NULL` (non modifiable en vente) |
| `famille_id` | `UUID` | `NOT NULL`, FK → `ref_famille_article(id)` (`ON DELETE RESTRICT`) |
| `sous_famille_id` | `UUID` | `NOT NULL`, FK → `ref_sous_famille_article(id)` (`ON DELETE RESTRICT`) |
| `unite_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — doit appartenir au `TypeVocabulaire` de code **`UNITE_MESURE`** du même `tenant_id` |
| `type_entite_indexation_id` | `UUID` | Nullable, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — si renseigné, doit appartenir au `TypeVocabulaire` de code **`TYPE_ENTITE`** du même `tenant_id`. Définit le niveau d'entité autorisé pour indexer les tarifs de l'article (`NULL` = tarification globale / non indexée par entité). |
| `soumis_fodec` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `prix_verrouille_facture` | `BOOLEAN` | `NOT NULL`, défaut `true` |
| `elements_lies_ids` | `JSONB` | `NOT NULL`, défaut `[]` — tableau d'`UUID` d'autres `ref_article_service` du même tenant |
| `statut` | `ArticleStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

#### `CharacteristicProfile` (`ref_profil_caracteristique`), `CharacteristicProfileLine` (`ref_profil_caracteristique_ligne`) & `ArticleCharacteristic` (`ref_article_caracteristique`)

##### `CharacteristicProfile` (`ref_profil_caracteristique` — En-tête du gabarit)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, type_article_id)`, `(tenant_id, marque_id)`, `(tenant_id, modele_id)` |
| `type_article_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — doit appartenir au `TypeVocabulaire` **`TYPE_ARTICLE`** du même `tenant_id` |
| `marque_id` | `UUID` | Nullable, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — si renseigné, doit appartenir au `TypeVocabulaire` **`MARQUE`** du même `tenant_id` |
| `modele_id` | `UUID` | Nullable, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — si renseigné, `marque_id` est **obligatoire** (`CHECK (modele_id IS NULL OR marque_id IS NOT NULL)`), doit appartenir au `TypeVocabulaire` **`MODELE`** du même `tenant_id` |
| `heriter_parent` | `BOOLEAN` | `NOT NULL`, défaut `true` — si `true`, fusionne avec les caractéristiques du niveau parent ; si `false`, remplace intégralement les niveaux parents |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires (`created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock`) |

- **Contrainte d'unicité PostgreSQL (`NULLS NOT DISTINCT`) :**
  `ALTER TABLE ref_profil_caracteristique ADD CONSTRAINT ref_profil_caracteristique_tenant_axes_unique UNIQUE NULLS NOT DISTINCT (tenant_id, type_article_id, marque_id, modele_id);`
  *(Garantit qu'un seul profil existe par combinaison `(tenant_id, type_article_id, NULL, NULL)`, `(tenant_id, type_article_id, marque_id, NULL)` ou `(tenant_id, type_article_id, marque_id, modele_id)`.)*

##### `CharacteristicProfileLine` (`ref_profil_caracteristique_ligne` — Détails du gabarit)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, profil_id)` et `(tenant_id, type_caracteristique_id)` |
| `profil_id` | `UUID` | `NOT NULL`, FK → `ref_profil_caracteristique(id)` (`ON DELETE CASCADE`) |
| `type_caracteristique_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — doit appartenir au `TypeVocabulaire` **`TYPE_CARACTERISTIQUE`** du même `tenant_id` |
| `saisie_libre` | `BOOLEAN` | `NOT NULL`, défaut `true` |
| `type_vocabulaire_id` | `UUID` | Nullable, FK → `ref_type_vocabulaire(id)` (`ON DELETE RESTRICT`) — **obligatoire si `saisie_libre === false`**, doit impérativement être **`NULL` si `saisie_libre === true`** |
| `obligatoire` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `ordre_affichage` | `INT` | `NOT NULL`, défaut `0` |
| `unite_affichage` | `VARCHAR(20)` | Nullable (ex. `MHz`, `Go`, `W`, `mm`) |
| `inclure_designation_pdf` | `BOOLEAN` | `NOT NULL`, défaut `false` |

- **Contraintes d'intégrité :**
  - `UNIQUE (tenant_id, profil_id, type_caracteristique_id)`.
  - `CHECK ((saisie_libre = true AND type_vocabulaire_id IS NULL) OR (saisie_libre = false AND type_vocabulaire_id IS NOT NULL))`.

##### `ArticleCharacteristic` (`ref_article_caracteristique` — Valeurs saisies sur chaque Article)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, article_id)` et `(tenant_id, type_caracteristique_id)` |
| `article_id` | `UUID` | `NOT NULL`, FK → `ref_article_service(id)` (`ON DELETE CASCADE`) |
| `type_caracteristique_id` | `UUID` | `NOT NULL`, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — doit appartenir au `TypeVocabulaire` **`TYPE_CARACTERISTIQUE`** du même `tenant_id` |
| `valeur_texte` | `VARCHAR(255)` | Nullable — renseigné lorsque `saisie_libre === true` (forcé à `NULL` si `saisie_libre === false`) |
| `valeur_vocabulaire_id` | `UUID` | Nullable, FK → `ref_vocabulaire(id)` (`ON DELETE RESTRICT`) — renseigné lorsque `saisie_libre === false` (forcé à `NULL` si `saisie_libre === true`) |

- **Contrainte d'unicité :** `UNIQUE (tenant_id, article_id, type_caracteristique_id)`.

### 3.7 Tarification Historisée : `Pricing` (`ref_tarification`) & `PricingPeriod` (`ref_tarification_periode`)

#### `Pricing` (`ref_tarification`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, article_id)`, `(tenant_id, secteur_zone_id)`, `(tenant_id, categorie_client_id)` |
| `article_id` | `UUID` | `NOT NULL`, FK → `ref_article_service(id)` (`ON DELETE RESTRICT`) |
| `secteur_zone_id` | `UUID` | Nullable, FK → `ref_secteur_zone(id)` (`ON DELETE RESTRICT`) — si renseigné et que l'article définit `type_entite_indexation_id`, doit satisfaire `secteur_zone.type_entite_id === article.type_entite_indexation_id` |
| `categorie_client_id` | `UUID` | Nullable, FK → `ref_categorie_client(id)` (`ON DELETE RESTRICT`) |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | Colonnes standard | Obligatoires |

- **Contrainte d'unicité par combinaison d'axes (PostgreSQL 15+ `NULLS NOT DISTINCT`) :**
  `CREATE UNIQUE INDEX ref_tarification_tenant_axes_unique ON ref_tarification (tenant_id, article_id, secteur_zone_id, categorie_client_id) NULLS NOT DISTINCT;`

#### `PricingPeriod` (`ref_tarification_periode`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, tarification_id, date_debut)` et `(tenant_id, tva_id)` |
| `tarification_id` | `UUID` | `NOT NULL`, FK → `ref_tarification(id)` (`ON DELETE RESTRICT`) |
| `tva_id` | `UUID` | `NOT NULL`, FK → `ref_tva(id)` (`ON DELETE RESTRICT`) |
| `prix_unitaire_ht` | `DECIMAL(15,3)` | `NOT NULL`, `>= 0` (exactement 3 décimales — millimes) |
| `date_debut` | `DATE` | `NOT NULL` |
| `date_fin` | `DATE` | **Nullable** (`NULL` = période actuellement ouverte ; contrainte `CHECK (date_fin IS NULL OR date_fin >= date_debut)`) |
| Audit | Colonnes standard | Obligatoires |

- **Index unique partiel PostgreSQL (unicité de la période ouverte) :**
  `CREATE UNIQUE INDEX ref_tarification_periode_single_open_idx ON ref_tarification_periode (tenant_id, tarification_id) WHERE date_fin IS NULL;`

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
- **Initialisation (Seed) :** Les clés système sont créées par tenant de manière idempotente (ex. `FODEC_RATE_BPS = 100`, `STAMP_DUTY_MILLIMES = 1000`, `DEFAULT_VAT_RATE = 19.00`, `DEFAULT_CURRENCY = "TND"`, `INVOICE_REMINDER_DAYS_BEFORE = 5`, ainsi que les clés Trésorerie & Impayés dont **`POLITIQUE_TRAITEMENT_IMPAYE = "SUIVI_PIECE"`**).
- **Paramètre `POLITIQUE_TRAITEMENT_IMPAYE` (Trésorerie — Lot 2) :**
  - `type_valeur = STRING`, `modifiable = true`, valeur par défaut `"SUIVI_PIECE"`.
  - **Valeurs autorisées :** `"SUIVI_PIECE"` (défaut recommandé pour les PME tunisiennes : les factures d'origine restent soldées et la pièce rejetée porte sa propre créance `reliquat_impaye_tnd`, représentable en banque ou régularisable) ou `"REOUVERTURE_FACTURE"` (contre-passation du lettrage et réouverture des factures/échéanciers d'origine). Toute autre valeur est rejetée avec `400 Bad Request` (`ERR-PARAM-INVALID-ENUM-VALUE`).
  - **Effet non rétroactif :** la modification de ce paramètre ne s'applique qu'aux **nouveaux** rejets bancaires ; les pièces déjà rejetées conservent leur `politique_impaye_appliquee` figée (*snapshot*).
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
- **Seed idempotent des types :** `ref_type_vocabulaire` est initialisé par tenant depuis un fichier de référence versionné (`apps/commercial-service/prisma/seeds/vocabulary-types.reference.json`) contenant les types standards : `TYPE_ENTITE`, `NATURE_FAMILLE`, `TYPE_ARTICLE` (`is_hierarchical: true`), `UNITE_MESURE`, **`MARQUE`** (`is_hierarchical: true`, marques fabricants/éditeurs), **`MODELE`** (`is_hierarchical: true`, modèles d'équipements/gammes), **`TYPE_CARACTERISTIQUE`** (`is_hierarchical: false`, ex. Fréquence, Capacité, Norme IP, Couleur, Connectivité...), `CATEGORIE_ARTICLE`, `CATEGORIE_CLIENT_TAG`, `GOUVERNORAT`, `TYPE_PIECE_JOINTE`, `CANAL_VENTE`. Le seed pré-peuple également de manière idempotente dans `ref_vocabulaire` :
  - pour `TYPE_ENTITE` : `DIRECTION_CENTRALE`, `DIRECTION_REGIONALE`, `GOUVERNORAT`, `ZONE`, `SECTEUR` ;
  - pour `NATURE_FAMILLE` : `BIEN`, `SERVICE`, `LICENCE`, `FORFAIT` ;
  - pour `TYPE_ARTICLE` : `SERVICE`, `LICENCE`, `BIEN`, `ELEMENT_FACTURATION` ;
  - pour `UNITE_MESURE` : `UNITE`, `FORFAIT`, `JOUR`, `HEURE`, `LICENCE`.
  Toutes ces valeurs restent librement modifiables ou extensibles par chaque tenant depuis l'écran **Vocabulaires**. L'exécution répétée du seed est strictement idempotente (`upsert` sur `(tenant_id, code)` et `(tenant_id, type_vocabulaire_id, code)`).
- **Cascade hiérarchique canonique `TYPE_ARTICLE → MARQUE → MODELE` :** la table `ref_vocabulaire_hierarchie` est exploitée pour structurer la cascade métier où un vocabulaire `TYPE_ARTICLE` est parent de `N` vocabulaires `MARQUE`, et chaque `MARQUE` est parente de `N` vocabulaires `MODELE`. Cette hiérarchie pilote le filtrage en cascade sur la fiche Article et sur les Profils de Caractéristiques.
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

### 4.4 TVA (`ref_tva`)
- **Seed idempotent par tenant :** initialise les 4 taux tunisiens standard (`TVA-0` à `0.00` %, `TVA-7` à `7.00` %, `TVA-13` à `13.00` %, `TVA-19` à `19.00` %) avec libellés FR et AR.
- **Unicité & Validation :** `code` normalisé `UPPER` unique sur `(tenant_id, code)` (`409 Conflict`, `ERR-TVA-001`) ; `taux` dans `[0.00..100.00]` avec au plus 2 décimales.
- **Intégrité & Cycle de vie :** aucune suppression physique si la TVA est référencée par au moins une famille (`ref_famille_article.tva_defaut_id`) ou une période tarifaire (`ref_tarification_periode.tva_id`) (`409 Conflict`, `ERR-TVA-IN-USE`). La désactivation logique (`PATCH /api/referentials/vat-rates/{id}/status`) masque la TVA des nouvelles saisies tout en préservant l'historique.

### 4.5 Catalogue des Articles (`ref_famille_article`, `ref_sous_famille_article`, `ref_article_service`)
- **Hiérarchie à 3 niveaux :** `Famille` → `Sous-Famille` (avec `parent_sous_famille_id` récursif optionnel au sein de la même `famille_id` et `path` matérialisé) → `Article / Service`.
- **Règles Famille :**
  - `nature_id` doit référencer un vocabulaire `ACTIF` du même tenant appartenant au `TypeVocabulaire` **`NATURE_FAMILLE`** (`400 Bad Request`, `ERR-FAM-INVALID-NATURE` sinon ; `404` si cross-tenant/absent).
  - `tva_defaut_id` doit référencer une TVA `ACTIF` de `ref_tva` du même tenant (`400 Bad Request`, `ERR-FAM-INVALID-TVA` si inactive ; `404` si cross-tenant/absent).
  - `compte_produit` numérique de 6 à 12 chiffres (`^\d{6,12}$`).
  - Suppression physique interdite ; désactivation bloquée si des sous-familles actives ou articles actifs y sont rattachés (`409 Conflict`, `ERR-FAM-002`).
- **Règles Sous-Famille :**
  - `famille_id` doit référencer une famille `ACTIF` du même tenant.
  - Si `parent_sous_famille_id` est renseigné, le parent doit appartenir à la **même `famille_id`** (`400`, `ERR-SFAM-FAMILY-MISMATCH`) et passer le contrôle anti-cycle (`400`, `ERR-SFAM-CYCLE`), avec recalcul atomique du `path` sur le nœud et tous ses descendants lors d'un déplacement.
  - `remise_max_pct` (si renseigné) dans `[0, 100]` gouverne le seuil de dérogation hiérarchique en vente.
  - Changement de `famille_id` interdit si la sous-famille possède des sous-familles filles ou des articles rattachés (`409 Conflict`, `ERR-SFAM-HAS-CHILDREN`).
  - Désactivation bloquée si des sous-familles filles actives ou des articles actifs y sont rattachés (`409 Conflict`, `ERR-SFAM-002`).
- **Règles Article / Service :**
  - Cohérence stricte : `sous_famille.famille_id === article.famille_id` (`400`, `ERR-ART-FAMILY-MISMATCH`).
  - `type_article_id` doit référencer un vocabulaire `ACTIF` du même tenant appartenant au `TypeVocabulaire` **`TYPE_ARTICLE`** (`400`, `ERR-ART-INVALID-TYPE`).
  - **Contrôles de cohérence hiérarchique `TYPE_ARTICLE → MARQUE → MODELE` :**
    - Si `marque_id` est renseigné : doit exister dans le même `tenant_id` (`404` sinon), appartenir au `TypeVocabulaire` **`MARQUE`** (`ACTIF`, sinon `400`, `ERR-ART-INVALID-BRAND`), et être lié comme enfant de `article.type_article_id` dans `ref_vocabulaire_hierarchie` **dès lors qu'au moins un lien hiérarchique enfant de type `MARQUE` existe pour ce `type_article_id`** (`400`, `ERR-ART-BRAND-HIERARCHY-MISMATCH` sinon).
    - Si `modele_id` est renseigné : `marque_id` est **obligatoire** (`400`, `ERR-ART-MODEL-REQUIRES-BRAND` sinon), `modele_id` doit exister dans le même `tenant_id` (`404` sinon), appartenir au `TypeVocabulaire` **`MODELE`** (`ACTIF`, sinon `400`, `ERR-ART-INVALID-MODEL`), et être lié comme enfant de `marque_id` dans `ref_vocabulaire_hierarchie` (`400`, `ERR-ART-MODEL-HIERARCHY-MISMATCH` sinon).
  - **Validation des caractéristiques techniques (`ref_article_caracteristique`) à l'enregistrement (`POST` / `PATCH`) :**
    - Le service exécute l'algorithme de résolution de profil (§4.11) pour `(article.type_article_id, article.marque_id, article.modele_id)`.
    - Si un profil résolu existe :
      1. Vérifie que chaque ligne marquée `obligatoire === true` dispose d'une valeur renseignée (chaîne non vide après `trim()` si `saisie_libre === true`, ou `valeur_vocabulaire_id` non null si `saisie_libre === false`) → sinon rejet `400 Bad Request` (`ERR-ART-CHAR-REQUIRED`).
      2. Si `saisie_libre === false` et qu'une valeur est transmise : vérifie que `valeur_vocabulaire_id` existe dans `ref_vocabulaire` pour le même `tenant_id` (`404` si cross-tenant/absent), est `ACTIF` et appartient au `type_vocabulaire_id` configuré sur la ligne du profil (`400 Bad Request`, `ERR-ART-CHAR-INVALID-VOCAB` sinon) ; force `valeur_texte = NULL`.
      3. Si `saisie_libre === true` et qu'une valeur est transmise : persiste `valeur_texte` et force `valeur_vocabulaire_id = NULL`.
    - En `PATCH`, la liste `caracteristiques` fournie remplace atomiquement (transaction Prisma) les lignes de `ref_article_caracteristique` de l'article.
  - `unite_id` doit référencer un vocabulaire `ACTIF` du même tenant appartenant au `TypeVocabulaire` **`UNITE_MESURE`** (`400`, `ERR-ART-INVALID-UNIT`).
  - `type_entite_indexation_id` (optionnel) : si renseigné, doit référencer un vocabulaire `ACTIF` du même tenant appartenant au `TypeVocabulaire` **`TYPE_ENTITE`** (`400`, `ERR-ART-INVALID-INDEX-TYPE`). Définit le niveau d'entité géographique/organisationnelle autorisé dans la fenêtre **Tarification** pour indexer les tarifs de cet article (`NULL` = tarification globale / non indexée par entité).
  - **Séparation Prix/TVA :** `prix_unitaire_ht` et `taux_tva` ne figurent plus sur la fiche article ; toute tarification (prix HT en millimes et TVA applicable) est portée exclusivement par `ref_tarification` / `ref_tarification_periode`.
  - `soumis_fodec` (`BOOLEAN`, défaut `false`) et `prix_verrouille_facture` (`BOOLEAN`, défaut `true`).
  - `elements_lies_ids[]` : chaque UUID doit exister dans `ref_article_service` du même tenant et ne peut contenir `article.id` lui-même (`400`, `ERR-ART-SELF-LINK`).
  - Statuts `ACTIF`, `INACTIF`, `OBSOLETE`. Suppression physique interdite.

### 4.6 Tarification Historisée par Périodes (`ref_tarification`, `ref_tarification_periode`)
- **Unicité par combinaison d'axes :** au sein d'un même `tenant_id`, il ne peut exister qu'une seule fiche `ref_tarification` pour une même combinaison `(article_id, secteur_zone_id, categorie_client_id)` (valeurs `NULL` traitées comme identiques via `NULLS NOT DISTINCT`). Tout doublon retourne `409 Conflict` (`ERR-TAR-DUPLICATE`).
- **Filtrage contextuel des articles éligibles à la création (`GET /api/referentials/pricing/available-articles`) :**
  - **Paramètres de requête optionnels :**
    - `q` : recherche texte insensible à la casse sur `code`, `designation_fr` et `designation_ar`.
    - `categorieClientId` : `UUID` ou absent/`null` (mappé sur `ref_tarification.categorie_client_id`).
    - `entiteIndexationId` : `UUID` ou absent/`null` (mappé sur `ref_tarification.secteur_zone_id`).
  - **Règle d'éligibilité (miroir exact de `NULLS NOT DISTINCT`) :** retourne exclusivement les articles de `ref_article_service` appartenant au **`tenant_id` courant** (issu uniquement de `x-tenant-id`), ayant **`statut = ACTIF`**, et pour lesquels il n'existe **aucune** ligne dans `ref_tarification` correspondant à la combinaison exacte `(tenant_id, article_id, secteur_zone_id, categorie_client_id)` en comparant `NULL` avec `NULL` (`IS NOT DISTINCT FROM`).
  - **Exemples normatifs :**
    - Si `categorieClientId` et `entiteIndexationId` sont absents/vides (tarif global par défaut) : exclut tous les articles ayant déjà un tarif global `(secteur_zone_id IS NULL, categorie_client_id IS NULL)`, mais **conserve** les articles actifs qui ne possèdent qu'un tarif spécifique à une catégorie client ou à une entité.
    - Si `categorieClientId = Grossiste` est sélectionné (et `entiteIndexationId` absent) : retourne tous les articles actifs n'ayant pas encore de tarif pour `(secteur_zone_id IS NULL, categorie_client_id = Grossiste)`, **même s'ils possèdent déjà un tarif global**.
- **Règle d'indexation par entité (`type_entite_indexation_id`) :**
  - Si `article.type_entite_indexation_id !== null` et `secteur_zone_id !== null`, l'entité `secteur_zone` référencée doit impérativement appartenir au même `tenant_id` (`404` sinon) et vérifier **`secteur_zone.type_entite_id === article.type_entite_indexation_id`** (`400 Bad Request`, `ERR-TAR-INDEX-ENTITY-MISMATCH` sinon).
  - Si `article.type_entite_indexation_id === null` et qu'un `secteur_zone_id` est fourni, le service rejette la requête (`400 Bad Request`, `ERR-TAR-INDEX-ENTITY-MISMATCH`) car l'article est configuré en tarification globale (non indexée par entité).
- **Unicité de la période ouverte (`date_fin IS NULL`) :**
  - Pour un même `tarification_id`, il existe **au maximum une seule période ouverte** (`date_fin IS NULL`), garantie à la fois par l'index unique partiel PostgreSQL (`WHERE date_fin IS NULL`) et par le contrôle applicatif dans `pricing.service.ts`.
  - Lors de la création d'une `ref_tarification`, une première période tarifaire ouverte (`date_fin = null`, `tva_id` actif du même tenant, `prix_unitaire_ht >= 0` en millimes, `date_debut`) est créée atomiquement.
- **Ouverture d'une nouvelle période & Clôture automatique à `J-1` (`POST /api/referentials/pricing/{id}/periods`) :**
  - Exécuté dans **une seule transaction atomique** :
    1. Charger la période ouverte courante (`date_fin IS NULL`) pour `(tenant_id, tarification_id)`.
    2. Vérifier strictement que **`new.date_debut > currentOpenPeriod.date_debut`** (comparaison de dates calendaires `YYYY-MM-DD`). Si `new.date_debut <= currentOpenPeriod.date_debut` → rejet `400 Bad Request` (`ERR-TAR-DATE-INVALID`).
    3. Valider que `tva_id` référence une TVA `ACTIF` de `ref_tva` du même tenant et que `prix_unitaire_ht >= 0` (3 décimales exactes).
    4. Mettre à jour la période ouverte précédente en fixant **`date_fin = new.date_debut - 1 jour`** (date calendaire exacte UTC).
    5. Insérer la nouvelle période avec **`date_fin = NULL`**.
    6. Publier l'événement `commercial.referential.pricing_period_opened` sur `commercial.events`.
- **Immuabilité de l'historique :**
  - Toute période déjà clôturée (`date_fin IS NOT NULL`) est **strictement en lecture seule**. Aucune modification ni suppression rétroactive n'est autorisée (`409 Conflict`, `ERR-TAR-PERIOD-CLOSED`).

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
  6. Tarification historisée active (`ref_tarification` + `ref_tarification_periode` couvrant `date` sur la combinaison `(article_id, secteur_zone_id, categorie_client_id)` la plus spécifique, puis globale, avec remise `0 %`).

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

### 4.11 Profils de Caractéristiques Articles & Algorithme de Résolution (`ref_profil_caracteristique`, `ref_profil_caracteristique_ligne`)
- **Règles CRUD & Intégrité :**
  - Un profil est identifié par ses axes `(type_article_id, marque_id?, modele_id?)` au sein d'un `tenant_id`.
  - **Unicité `NULLS NOT DISTINCT` :** toute tentative de créer ou modifier un profil sur une combinaison déjà existante (y compris avec `marque_id = NULL` et/ou `modele_id = NULL`) retourne `409 Conflict` (`ERR-CHAR-PROF-DUPLICATE`).
  - **Interdiction de `MODELE` sans `MARQUE` :** si `modele_id` est renseigné alors que `marque_id` est `NULL` → rejet `400 Bad Request` (`ERR-CHAR-PROF-MODEL-REQUIRES-BRAND`).
  - **Cohérence hiérarchique :** les mêmes contrôles `TYPE_ARTICLE → MARQUE → MODELE` via `ref_vocabulaire_hierarchie` que sur `ref_article_service` s'appliquent (`ERR-ART-INVALID-TYPE`, `ERR-ART-INVALID-BRAND`, `ERR-ART-BRAND-HIERARCHY-MISMATCH`, `ERR-ART-INVALID-MODEL`, `ERR-ART-MODEL-HIERARCHY-MISMATCH`).
  - **Validation des lignes (`ref_profil_caracteristique_ligne`) :**
    - `type_caracteristique_id` doit référencer un vocabulaire `ACTIF` du même `tenant_id` appartenant au `TypeVocabulaire` **`TYPE_CARACTERISTIQUE`** (`400`, `ERR-CHAR-PROF-INVALID-CHAR-TYPE` ; `404` si cross-tenant/absent).
    - Unicité de `type_caracteristique_id` au sein d'un même profil.
    - Si `saisie_libre === false` : `type_vocabulaire_id` est **obligatoire** et doit référencer un `ref_type_vocabulaire` existant du même `tenant_id` (`400`, `ERR-CHAR-PROF-VOCAB-TYPE-REQUIRED` ; `404` si cross-tenant/absent).
    - Si `saisie_libre === true` : `type_vocabulaire_id` doit impérativement être `NULL` (`400`, `ERR-CHAR-PROF-VOCAB-TYPE-FORBIDDEN`).
- **Algorithme déterministe de résolution (`GET /api/referentials/characteristic-profiles/resolve`) :**
  - **Paramètres :** `typeArticleId` (requis, UUID), `marqueId` (optionnel, UUID), `modeleId` (optionnel, UUID — rejet `400` `ERR-CHAR-PROF-MODEL-REQUIRES-BRAND` si fourni sans `marqueId`).
  - **Étape 1 — Recherche jusqu'à 3 profils `ACTIF` du tenant courant par ordre de spécificité croissante :**
    1. **Niveau 1 (Base — `TYPE_ARTICLE`) :** `(tenant_id, typeArticleId, NULL, NULL)`
    2. **Niveau 2 (Marque — `MARQUE`) :** `(tenant_id, typeArticleId, marqueId, NULL)` *(uniquement si `marqueId` est fourni)*
    3. **Niveau 3 (Modèle — `MODELE`) :** `(tenant_id, typeArticleId, marqueId, modeleId)` *(uniquement si `modeleId` est fourni)*
  - **Étape 2 — Fusion / Héritage séquentiel (du niveau 1 au niveau 3) :**
    - On maintient une table indexée par `type_caracteristique_id`.
    - Si un niveau n'a aucun profil `ACTIF`, on conserve intégralement le résultat accumulé au niveau précédent (repli automatique sur le parent).
    - Si un niveau possède un profil `ACTIF` avec **`heriter_parent === false`**, il **remplace complètement** la liste des caractéristiques accumulées aux niveaux précédents.
    - Si un niveau possède un profil `ACTIF` avec **`heriter_parent === true`**, il **fusionne** ses lignes avec celles héritées ; en cas de même `type_caracteristique_id`, la définition du niveau le plus spécifique surcharge celle du parent (y compris `saisie_libre`, `type_vocabulaire_id`, `obligatoire`, `ordre_affichage`, `unite_affichage`, `inclure_designation_pdf` et `source_level`).
  - **Étape 3 — Tri & Enrichissement :**
    - Retourne la liste finale ordonnée par **`ordre_affichage ASC`** (puis par `type_caracteristique.libelle_fr ASC`).
    - Chaque ligne inclut son **`source_level`** (`TYPE_ARTICLE` | `MARQUE` | `MODELE`) ainsi que, lorsque `saisie_libre === false`, la liste complète des valeurs **`ref_vocabulaire` actives** (`statut = ACTIF`) du `type_vocabulaire_id` pour le tenant courant (triées par `ordre_affichage ASC`, `libelle_fr ASC`).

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
| `ERR-TVA-001` | `409` | Code TVA déjà existant dans le tenant (`ref_tva`) |
| `ERR-TVA-IN-USE` | `409` | Tentative de suppression d'une TVA déjà référencée par une famille ou une période tarifaire |
| `ERR-FAM-001` | `409` | Code famille d'articles déjà existant dans le tenant |
| `ERR-FAM-002` | `409` | Suppression/désactivation bloquée sur famille liée à des éléments actifs |
| `ERR-FAM-INVALID-NATURE` | `400` | `nature_id` n'appartient pas au `TypeVocabulaire` `NATURE_FAMILLE` actif du tenant |
| `ERR-FAM-INVALID-TVA` | `400` | `tva_defaut_id` référence une TVA inactive de `ref_tva` |
| `ERR-SFAM-001` | `409` | Code sous-famille déjà existant dans le tenant |
| `ERR-SFAM-002` | `409` | Désactivation bloquée sur sous-famille ayant des sous-familles ou articles actifs |
| `ERR-SFAM-CYCLE` | `400` | Référence circulaire sur `ref_sous_famille_article.parent_sous_famille_id` |
| `ERR-SFAM-FAMILY-MISMATCH` | `400` | `parent_sous_famille_id` n'appartient pas à la même `famille_id` |
| `ERR-SFAM-HAS-CHILDREN` | `409` | Changement de `famille_id` interdit sur une sous-famille ayant des enfants ou articles |
| `ERR-ART-001` | `409` | Code article déjà existant dans le tenant |
| `ERR-ART-FAMILY-MISMATCH` | `400` | `sous_famille_id` n'appartient pas à `famille_id` |
| `ERR-ART-INVALID-TYPE` | `400` | `type_article_id` n'appartient pas au `TypeVocabulaire` `TYPE_ARTICLE` actif du tenant |
| `ERR-ART-INVALID-BRAND` | `400` | `marque_id` n'appartient pas au `TypeVocabulaire` `MARQUE` actif du tenant |
| `ERR-ART-BRAND-HIERARCHY-MISMATCH` | `400` | `marque_id` n'est pas liée comme enfant de `type_article_id` dans `ref_vocabulaire_hierarchie` (alors que des liens existent) |
| `ERR-ART-MODEL-REQUIRES-BRAND` | `400` | `modele_id` renseigné sans `marque_id` sur un article |
| `ERR-ART-INVALID-MODEL` | `400` | `modele_id` n'appartient pas au `TypeVocabulaire` `MODELE` actif du tenant |
| `ERR-ART-MODEL-HIERARCHY-MISMATCH` | `400` | `modele_id` n'est pas lié comme enfant de `marque_id` dans `ref_vocabulaire_hierarchie` |
| `ERR-ART-CHAR-REQUIRED` | `400` | Caractéristique marquée `obligatoire = true` dans le profil résolu non renseignée sur l'article |
| `ERR-ART-CHAR-INVALID-VOCAB` | `400` | `valeur_vocabulaire_id` n'appartient pas au `type_vocabulaire_id` configuré sur la ligne du profil résolu (ou vocabulaire inactif) |
| `ERR-ART-INVALID-UNIT` | `400` | `unite_id` n'appartient pas au `TypeVocabulaire` `UNITE_MESURE` actif du tenant |
| `ERR-ART-INVALID-INDEX-TYPE` | `400` | `type_entite_indexation_id` n'appartient pas au `TypeVocabulaire` `TYPE_ENTITE` actif du tenant |
| `ERR-ART-SELF-LINK` | `400` | Un article ne peut pas se référencer lui-même dans `elements_lies_ids` |
| `ERR-CHAR-PROF-DUPLICATE` | `409` | Profil de caractéristiques déjà existant pour `(tenant_id, type_article_id, marque_id, modele_id)` (`NULLS NOT DISTINCT`) |
| `ERR-CHAR-PROF-MODEL-REQUIRES-BRAND` | `400` | `modele_id` renseigné sans `marque_id` sur un profil de caractéristiques ou une requête `/resolve` |
| `ERR-CHAR-PROF-INVALID-CHAR-TYPE` | `400` | `type_caracteristique_id` n'appartient pas au `TypeVocabulaire` `TYPE_CARACTERISTIQUE` actif du tenant |
| `ERR-CHAR-PROF-VOCAB-TYPE-REQUIRED` | `400` | `type_vocabulaire_id` manquant alors que `saisie_libre = false` |
| `ERR-CHAR-PROF-VOCAB-TYPE-FORBIDDEN` | `400` | `type_vocabulaire_id` renseigné alors que `saisie_libre = true` |
| `ERR-TAR-DUPLICATE` | `409` | Combinaison `(article_id, secteur_zone_id, categorie_client_id)` déjà existante dans `ref_tarification` |
| `ERR-TAR-INDEX-ENTITY-MISMATCH` | `400` | `secteur_zone.type_entite_id` ne correspond pas à `article.type_entite_indexation_id` (ou article non indexé) |
| `ERR-TAR-DATE-INVALID` | `400` | `new.date_debut <= currentOpenPeriod.date_debut` lors de l'ouverture d'une nouvelle période tarifaire |
| `ERR-TAR-PERIOD-CLOSED` | `409` | Tentative de modification ou suppression rétroactive d'une période tarifaire déjà clôturée (`date_fin IS NOT NULL`) |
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
| `taxes:manage` *(existant)* | `ACTION` | `REFERENTIALS` | `permissions.referentials.taxesManage` | CRUD Référentiel TVA (`ref_tva`) |
| `products:manage` *(existant)* | `ACTION` | `REFERENTIALS` | `permissions.referentials.productsManage` | CRUD Familles, Sous-Familles, Articles/Services & Profils de Caractéristiques |
| `customers:manage` *(existant)* | `ACTION` | `REFERENTIALS` | `permissions.referentials.customersManage` | CRUD Catégories Clients & Clients |
| `price_lists:manage` | `ACTION` | `REFERENTIALS` | `permissions.referentials.priceListsManage` | CRUD Tarification historisée (`ref_tarification` / périodes) & Fiches Tarifs |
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
- `commercial.referential.pricing_period_opened`

Payload normatif : `entity_type` (ex. `GENERAL_PARAMETER`, `VOCABULARY`, `SECTOR_ZONE`, `VAT_RATE`, `ARTICLE_FAMILY`, `ARTICLE_SUBFAMILY`, `ARTICLE_SERVICE`, `CHARACTERISTIC_PROFILE`, `PRICING`, `PRICING_PERIOD`, `CUSTOMER_CATEGORY`, `CUSTOMER`, `PRICE_LIST`, `PAYMENT_TERM`, `REASON_ACTION`, `PENALTY_FORMULA`), `entity_id` (`UUID`), `code` (`string`), `previous_status?`, `new_status?`, `changed_fields[]`.  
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
    - **Prêts à accueillir les lots suivants :** Secteurs/Zones (`/referentials/sectors`), TVA (`/referentials/vat`), Catalogue Articles (`/referentials/catalog`), **Profils de Caractéristiques (`/referentials/characteristic-profiles`)**, Tarification (`/referentials/pricing`), Catégories Clients (`/referentials/customer-categories`), **Clients (`/referentials/clients`, `/referentials/clients/new`, `/referentials/clients/:id/edit` — CRUD Master Data)**, Fiches Tarifs (`/referentials/price-lists`), Modalités de paiement (`/referentials/payment-terms`), Motifs/Relances (`/referentials/reasons-dunning`), Formules de pénalité (`/referentials/penalty-formulas`).
  - **Rattachement distinct du Cockpit Client 360° sous le menu parent « Ventes » :** l'entrée **Fiche Client 360°** (`/clients` pour l'annuaire orienté pilotage, `/clients/:id` pour le cockpit décisionnel) est rattachée au groupe **Ventes** (`nav.groups.sales`, protégé par `menu:sales`), strictement séparée de l'administration Master Data **Paramétrage → Clients** (`/referentials/clients`). Les anciennes URL `/referentials/customers*` redirigent de façon rétrocompatible (`/referentials/customers` → `/referentials/clients`, `/referentials/customers?selectedId=:id` et `/referentials/customers/:id` → `/clients/:id`, `/referentials/customers/new` → `/referentials/clients/new`, `/referentials/customers/:id/edit` → `/referentials/clients/:id/edit`).
  - **Visibilité RBAC :** Le menu parent « Paramétrage » n'est affiché dans la sidebar que si l'utilisateur dispose d'au moins une permission donnant accès à l'un de ses sous-éléments actifs (`referentials:read` ou une permission `*:manage` correspondante).
  - **Ouverture automatique (Deep-link) :** Une navigation directe vers une URL enfant (ex. `/referentials/vocabularies`, `/referentials/parameters`, ...) déplie automatiquement le menu parent « Paramétrage » et met en surbrillance l'entrée active (`aria-current="page"`).
  - **RTL & Thème :** Chevrons directionnels conformes RTL, indentation logique (`ps-*`/`ms-*`/`border-s`) et tokens sémantiques Clair/Sombre.

### 7.1 Écran Paramètres Généraux (`/referentials/parameters`)
- Sous-élément du menu parent **« Paramétrage »**, accessible si `<Can anyOf={["referentials:read", "parameters:manage"]}>`.
- DataTable `@tanstack/react-table` avec recherche plein texte et filtre par `type_valeur`.
- **Édition de valeur uniquement :** bouton « Modifier la valeur » ouvrant un `Sheet` ou une édition contrôlée selon `type_valeur` (désactivé si `modifiable = false`). **Aucun bouton de création ni de suppression.**
- **Paramètres énumérés avec aide contextuelle FR/AR :** pour les paramètres à valeurs contraintes (notamment `POLITIQUE_TRAITEMENT_IMPAYE` : `SUIVI_PIECE` | `REOUVERTURE_FACTURE`, `ENCOURS_LIBERATION_CHEQUE_TRAITE`, `PLAFOND_PAIEMENT_ESPECES_MODE`), le tiroir d'édition affiche un sélecteur contrôlé (`Select`) accompagné d'un texte d'aide bilingue FR/AR expliquant l'impact métier exact et le caractère non rétroactif du changement.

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

### 7.4 Écran TVA (`/referentials/vat-rates`)
- Sous-élément du menu parent **« Paramétrage »**, accessible si `<Can anyOf={["referentials:read", "taxes:manage"]}>`.
- Liste paginée/filtrable avec recherche texte (`code`, `libelle`, `libelle_ar`) et filtre statut (`ACTIF` / `INACTIF`).
- Création / édition via `Sheet` ou `Dialog` (`code` isolé `dir="ltr" tabular-nums`, `taux` en % `dir="ltr" tabular-nums`, `libelle` FR, `libelle_ar` RTL), activation / désactivation logique (pas de suppression physique si référencée).

### 7.5 Écran Unique « Catalogue des Articles » (`/referentials/catalog`)
- Layout maître-détail en deux volets logiques (`start` / `end`) :
  - **Volet `start` :** **TreeView** arborescent unique affichant `Famille → Sous-Famille (récursive) → Article / Service` avec icônes distinctes par type de nœud, recherche et filtres (`Nature` issu de `NATURE_FAMILLE`, `Statut`).
  - **Volet `end` — 3 panneaux de détails strictement séparés selon le nœud sélectionné :**
    1. **Panneau Détails Famille :** `code` (LTR), `libelle_fr/ar`, `nature_id` (dropdown issu du vocabulaire `NATURE_FAMILLE`), `tva_defaut_id` (dropdown issu de `ref_tva`), `compte_produit` (LTR), `axe_analytique_code` (LTR), statut, bouton « + Nouvelle Sous-Famille ».
    2. **Panneau Détails Sous-Famille :** `code` (LTR), `famille_id`, `parent_sous_famille_id` (sous-famille parente de la même famille), `libelle_fr/ar`, `remise_max_pct`, `description`, statut, boutons « + Sous-Famille fille » et « + Nouvel Article ».
    3. **Panneau Détails Article / Service :** `code` (LTR, `<Label required />`), `type_article_id` (dropdown `<Label required />` issu du vocabulaire `TYPE_ARTICLE`), **`marque_id`** (combobox/select optionnel en cascade filtré sur les enfants `MARQUE` du `TYPE_ARTICLE` via `ref_vocabulaire_hierarchie`), **`modele_id`** (combobox/select optionnel en cascade filtré sur les enfants `MODELE` de la `MARQUE` via `ref_vocabulaire_hierarchie`, désactivé tant qu'aucune `Marque` n'est sélectionnée), `designation_fr/ar`, `famille_id`, `sous_famille_id` (filtré en cascade), `unite_id` (dropdown issu de `UNITE_MESURE`), `type_entite_indexation_id` (dropdown optionnel issu de `TYPE_ENTITE` — « Global / non indexé » si vide), switch `soumis_fodec`, switch `prix_verrouille_facture`, sélecteur multi-valeurs `elements_lies_ids`, statut (`ACTIF` / `INACTIF` / `OBSOLETE`). *(Aucun champ prix ni TVA sur la fiche article.)*
       - **Section dédiée « Caractéristiques techniques » (en bas du panneau Article) :**
         - Se charge automatiquement via `GET /api/referentials/characteristic-profiles/resolve` dès la sélection de `type_article_id`, puis se réactualise automatiquement lors du changement de `marque_id` ou `modele_id`.
         - Affiche pour chaque caractéristique du profil résolu (ordonnée par `ordre_affichage ASC`) :
           - un champ texte (avec suffixe `unite_affichage` si renseigné) lorsque `saisie_libre === true` ;
           - un select alimenté par les valeurs `ref_vocabulaire` actives retournées par `/resolve` lorsque `saisie_libre === false`.
         - Affiche dynamiquement l'astérisque rouge **`<Label required />`** (et `aria-required="true"`) sur toute caractéristique marquée `obligatoire === true`, avec la légende discrète `* Champs obligatoires` / `* حقول إلزامية` (règle `06-ui-i18n-theming.md`, zéro `*` en dur dans les fichiers i18n).
         - **Préservation UX (zéro ressaisie) :** lorsque l'utilisateur change de `Marque` ou de `Modèle`, les valeurs déjà saisies dans le formulaire sont automatiquement conservées pour tout `type_caracteristique_id` toujours présent dans le nouveau profil résolu.

### 7.6 Écran « Profils de Caractéristiques » (`/referentials/characteristic-profiles`)
- Sous-élément du menu parent **« Paramétrage »**, accessible si `<Can anyOf={["referentials:read", "products:manage"]}>`.
- **Vue Liste :** DataTable filtrable par `TYPE_ARTICLE`, `MARQUE`, `MODELE`, `Statut` (`ACTIF` / `INACTIF`) + bouton **« + Nouveau profil »** (conditionné par `<Can permission="products:manage">`), avec les 4 états UI obligatoires (*Skeleton*, *Empty*, *Error + Réessayer*, *Success*).
- **Formulaire Maître-Détail :**
  - **En-tête :** selects en cascade (`TYPE_ARTICLE` `<Label required />` → `MARQUE` filtrée via `ref_vocabulaire_hierarchie` → `MODELE` filtré via `ref_vocabulaire_hierarchie`), switch **`Hériter des caractéristiques du niveau parent`** (`heriter_parent`, défaut `true`), légende discrète `* Champs obligatoires` / `* حقول إلزامية`.
  - **Grille dynamique des lignes (`ref_profil_caracteristique_ligne`) :** ajout / suppression / réordonnancement de lignes avec en-têtes de colonnes `<Label required />` sur les colonnes obligatoires :
    - `TYPE_CARACTERISTIQUE` (select `<Label required />` issu du vocabulaire `TYPE_CARACTERISTIQUE`),
    - switch `Saisie libre` (`saisie_libre`),
    - select conditionnel `Type de vocabulaire` (`type_vocabulaire_id`, **`required` dynamique** via `<Label required={!line.saisie_libre} />` et `aria-required={!line.saisie_libre}`, masqué/désactivé si `saisie_libre === true`),
    - switch `Obligatoire`, `Unité` (`unite_affichage`, `dir="ltr"`), `Ordre` (`ordre_affichage`, `dir="ltr" tabular-nums`), switch `Inclure désignation PDF`.
  - **Bouton « Aperçu du profil fusionné » :** appelle `GET /api/referentials/characteristic-profiles/resolve` pour la combinaison courante et affiche dans un tiroir/panneau la liste finale fusionnée avec un badge indiquant le niveau source (`TYPE_ARTICLE`, `MARQUE` ou `MODELE`) de chaque caractéristique.
  - Conformité stricte FR/AR (zéro texte en dur), RTL/LTR (propriétés logiques Tailwind, `rtl:rotate-180`), Dark/Light (tokens sémantiques).

### 7.7 Écran « Tarification » (`/referentials/pricing`)
- Sous-élément du menu parent **« Paramétrage »**, accessible si `<Can anyOf={["referentials:read", "price_lists:manage"]}>`.
- **Formulaire « Nouvelle Tarification » — Filtrage contextuel des articles éligibles :**
  - À l'ouverture du formulaire (portée globale par défaut : `entiteIndexationId = null`, `categorieClientId = null`), le sélecteur d'article appelle `GET /api/referentials/pricing/available-articles` et n'affiche que les articles actifs éligibles pour cette combinaison exacte.
  - Tout changement de **Catégorie Client** (`categorieClientId`), d'**Entité d'indexation** (`entiteIndexationId`) ou de recherche (`q`) rafraîchit dynamiquement la liste des articles éligibles via `GET /api/referentials/pricing/available-articles`.
  - **Prévention des collisions d'unicité :** si un article déjà sélectionné dans le formulaire ne fait plus partie des articles éligibles après changement de catégorie client ou d'entité d'indexation, l'interface affiche un avertissement inline clair (ou réinitialise la sélection avec message explicite) afin d'empêcher en amont toute collision `409 Conflict` (`ERR-TAR-DUPLICATE`).
  - **État vide explicite (FR/AR — zéro texte en dur, namespace `referentials`) :** si aucun article n'est éligible pour la combinaison choisie, le sélecteur affiche un état vide explicite (FR : *« Tous les articles actifs disposent déjà d'une tarification pour cette combinaison »* ; AR : *« جميع الأصناف النشطة لها تسعيرة بالفعل لهذه التوليفة »*).
- **Sélection d'article & Combinaisons d'indexation :**
  - Recherche et sélection d'un article actif du catalogue.
  - Affichage et création des fiches de tarification (`ref_tarification`) par combinaison d'axes :
    - Sélecteur **Entité / Secteur** (`secteur_zone_id`) dynamiquement filtré sur les entités dont `type_entite_id === article.type_entite_indexation_id` (désactivé/masqué si `article.type_entite_indexation_id === null`).
    - Sélecteur optionnel **Catégorie Client** (`categorie_client_id`).
- **Période ouverte courante & Historique chronologique :**
  - Mise en évidence de la **période ouverte courante** (`date_fin = null`) avec son prix unitaire HT (`dir="ltr" tabular-nums`, 3 décimales TND), sa TVA (`ref_tva`) et sa `date_debut`.
  - Tableau chronologique en lecture seule des **périodes clôturées** (`date_fin != null`, aucun bouton d'édition ni de suppression).
- **Action « Ouvrir une nouvelle période tarifaire » :**
  - Formulaire saisissant `date_debut`, `prix_unitaire_ht` (3 décimales TND, `dir="ltr"`), et `tva_id` (pré-rempli depuis la période courante ou `famille.tva_defaut_id`).
  - Affiche explicitement un bandeau d'information indiquant la **date de clôture automatique (`J-1`)** qui sera appliquée à la période ouverte précédente avant confirmation.

### 7.8 Écrans Complémentaires (CRUD 07 à 12)
- **Catégories Clients (`/referentials/customer-categories`) :** Table + `Sheet` avec badges de risque sémantiques (`SOLVABLE` Emerald, `MOYENNEMENT_SOLVABLE` Sky, `A_RISQUE` Amber, `PONCTUEL` Secondary).
- **Clients — CRUD Master Data (`/referentials/clients`, `/referentials/clients/new`, `/referentials/clients/:id/edit`) :**
  - **Responsabilité exclusive :** gestion pure des données de référence client (*Master Data*) : identité fiscale (MF/CIN, RNE, exonération / suspension TVA, exonération FODEC / Timbre), catégorie tarifaire & rattachement `(Entité / Secteur, Catégorie Client)`, plafond crédit (`encours_autorise_tnd`), conditions de paiement (`modalite_paiement_id`), niveau de risque, contacts (`email_facturation`, `telephone`), adresse et activation/désactivation (`ACTIF` ↔ `INACTIF`).
  - **Permissions RBAC :** liste consultable avec `anyOf: ["referentials:read", "customers:manage"]` ; routes `/new`, `/:id/edit` et mutations `POST` / `PATCH` protégées exclusivement par `customers:manage`.
  - **Formulaire structuré en 3 onglets** (*Identité & Fiscalité / Suspension TVA*, *Paramètres Financiers & Encours*, *Contacts*) respectant strictement la règle `<Label required />` (astérisque rouge centralisé, `aria-required="true"`, évaluation dynamique pour la suspension TVA, légende `* Champs obligatoires` / `* حقول إلزامية`). `encours_consomme_tnd` est affiché en lecture seule (`dir="ltr" tabular-nums`) ; badge verrouillé si `BLOQUE_RECOUVREMENT` ou `CONTENTIEUX`.
  - **Pont bidirectionnel avec la Vue 360° :** en mode édition (`/referentials/clients/:id/edit`), un bouton **« Ouvrir la Vue 360° »** pointe vers `/clients/:id`. Lorsque la page d'édition est ouverte depuis le cockpit 360° avec `?from=360` (ou `location.state.from === "360"`), la sauvegarde ou le retour ramène automatiquement l'utilisateur vers `/clients/:id` (sinon retour vers `/referentials/clients`).
- **Fiches Tarifs (`/referentials/price-lists`) :** Vue maître-détail (En-tête + grille éditable de paliers `[qte_min, qte_max]`, prix HT, remise %), validation instantanée anti-chevauchement, actions *Activer*, *Archiver* et *Dupliquer (avec révision %)*.
- **Modalités de Paiement (`/referentials/payment-terms`) :** Table + éditeur de tranches affichant la somme dynamique en temps réel (vert si `= 100,00 %`, rose bloquant sinon).
- **Motifs & Scénarios de Relance (`/referentials/reasons-dunning`) :** Filtre par `categorie_usage` en tête + tableau CRUD avec affichage conditionnel des champs d'escalade (`mode_declenchement`, `delai_apres_echeance_j`, `ordre_escalade`, `modele_message_code`) pour `ACTION_RECOUVREMENT`.
- **Formules de Pénalité (`/referentials/penalty-formulas`) :** Table + éditeur d'expression affichant la whitelist cliquable des variables/fonctions + **panneau Simulateur temps réel** appelant `POST /api/referentials/penalty-formulas/simulate` avec affichage du résultat en TND (`dir="ltr" tabular-nums`).

---

## 8. Cockpit Client 360° (V1 + V2) & Séparation Architecturale CRUD vs Pilotage

### 8.1 Règle d'Architecture Produit — Séparation CRUD Client vs Cockpit Client 360°

L'architecture produit sépare strictement l'administration des données de référence client de la consultation/pilotage commercial et financier :

| Axe | Paramétrage → `Clients` (CRUD Master Data) | Ventes → `Fiche Client 360°` (Pilotage opérationnel) |
| :--- | :--- | :--- |
| **Routes canoniques** | `/referentials/clients`, `/referentials/clients/new`, `/referentials/clients/:id/edit` | `/clients` (annuaire de recherche orienté pilotage, champ de recherche auto-focus), `/clients/:id` (cockpit décisionnel) |
| **Menu Sidebar** | Groupe **Paramétrage** (`nav.groups.settings`) → `Clients` | Groupe **Ventes** (`nav.groups.sales`, `menu:sales`) → `Fiche Client 360°` |
| **Permissions RBAC (code livré)** | Liste : `anyOf: ["referentials:read", "customers:manage"]` ; Création/Édition/Statut : `customers:manage` | Accès `/clients`, `/clients/:id`, `/dashboard`, `/analytics` : `anyOf: ["referentials:read", "customers:manage", "sales:read", "sales.invoices.read", "treasury:read"]` ; Relevé & PDF (`/statement`, `/statement/pdf`) : idem + `payment:create`, `payment:allocate` |
| **Édition de données** | Formulaire complet Master Data avec `<Label required />` et légende obligatoire | **Aucun formulaire d'édition embarqué** — onglet *Infos & Coordonnées* strictement en **lecture seule** (avec boutons de copie rapide MF/Email/Téléphone) |

- **Pont bidirectionnel & navigation croisée :**
  - **Cible par défaut de `DocumentReferenceLink` (`CLIENT`) :** sur toute la chaîne documentaire (`Devis`, `BC`, `BL`, `Factures`, `Avoirs`, `Règlements`, `Portefeuille`, `Bordereaux`), `DOCUMENT_LINK_REGISTRY.CLIENT.buildUrl(id)` (dans `apps/erp-web/src/lib/document-links.ts`, protégé par `readPermissionsAnyOf: ["referentials:read", "customers:manage"]`) pointe vers **`/clients/:id`**.
  - **Depuis le Cockpit 360° → Édition CRUD :** l'en-tête persistant (`Client360Header`) et l'onglet *Infos & Coordonnées* affichent un bouton **« Modifier la fiche »** conditionné par `<Can permission="customers:manage">` pointant vers `/referentials/clients/:id/edit?from=360` (avec `state={{ from: "360" }}`) pour un retour automatique vers `/clients/:id` après sauvegarde.
  - **Depuis l'Édition CRUD → Cockpit 360° :** le formulaire d'édition (`/referentials/clients/:id/edit`) propose le bouton **« Ouvrir la Vue 360° »** → `/clients/:id`.
  - **Sélecteur rapide de client (`Client360Switcher`) :** intégré dans l'en-tête sticky de `/clients/:id` pour basculer instantanément vers un autre client sans repasser par l'annuaire.
  - **Actions rapides pré-remplies :** boutons conditionnés par RBAC dans l'en-tête sticky (`+ Devis` `quote:create`, `+ Commande` `order:create`/`sales.orders.write`, `+ Facture` `invoice:create`/`sales.invoices.write`, `+ Règlement` `payment:create`, `PDF Relevé`) pré-remplissant `?clientId=:id`.
  - **Dégradation RBAC propre (zéro `403` visuel) :** côté UI, chaque bouton, KPI, alerte et onglet non autorisé est masqué proprement sans déclencher d'appel API interdit ; côté backend (`client-360.service.ts`), `GET /api/clients/:id/dashboard` applique en plus un filtrage *defense-in-depth* à partir du header `x-user-permissions` (`permissionsScope: { sales, treasury }`) en renvoyant `null` sur les KPIs/compteurs hors périmètre et en filtrant `activiteRecente` et `alertes`.

---

### 8.2 Helper Métier Mutualisable (`apps/commercial-service/src/lib/customer-receivables.ts`)

Module pur sans dépendance Prisma ni HTTP, utilisant exclusivement des entiers `BigInt` en **millimes** (`TND`, `Decimal(15,3)`), conçu pour être partagé sans duplication entre **`client-360`** et les tranches ultérieures **`05-dunning-recovery`** (Recouvrement & Relances) et **`06-dashboard-reporting`** (Pilotage & BI).

#### 8.2.1 Invariant Unique de Créance Ouverte Client (Anti-Double Comptage)
$$\text{Créance ouverte} = \sum \text{com\_facture.reliquat\_tnd} + \sum \text{com\_reglement.reliquat\_impaye\_tnd}$$

- **En mode `SUIVI_PIECE` (défaut recommandé) :** lors d'un rejet bancaire, la facture d'origine reste soldée (`com_facture.reliquat_tnd = 0.000`) et la pièce rejetée porte sa propre créance dans `com_reglement.reliquat_impaye_tnd`. L'invariant évite tout double comptage.
- **En mode `REOUVERTURE_FACTURE` :** lors d'un rejet bancaire, le lettrage est contre-passé, `com_facture.reliquat_tnd` est réouvert à hauteur du montant impayé et `com_reglement.reliquat_impaye_tnd = 0.000`. La formule reste identique et exacte.

#### 8.2.2 Distinction Stricte : Créance Ouverte vs Portefeuille en Cours
- **Créance ouverte exigible (`creanceOuverteTnd`) :** exclusivement les factures ouvertes (`reliquat_tnd > 0`) et impayés ouverts (`reliquat_impaye_tnd > 0`).
- **Portefeuille en cours (`portefeuilleEnCoursTnd`, `nbPiecesPortefeuille`) :** somme des pièces (`CHEQUE`, `EFFET_TRAITE`) aux statuts `EN_PORTEFEUILLE` ou `REMIS_EN_BANQUE`. Ces montants ne sont **jamais** additionnés à `creanceOuverteTnd`.
- **Lien avec `ENCOURS_LIBERATION_CHEQUE_TRAITE` :** le dashboard expose `encoursLiberationMode` (`A_LA_RECEPTION` | `A_L_ENCAISSEMENT`) issu de `ref_parametre_general` afin d'expliciter dans le KPI Plafond/Encours si les chèques/traites en portefeuille libèrent l'encours consommé dès réception ou uniquement après encaissement bancaire effectif.

#### 8.2.3 Balance Âgée en 5 Tranches Réconciliée (`computeCustomerReceivablesAndAging`)
Répartition déterministe par date d'échéance (`joursRetard = referenceDateUtc - dueDateUtc`) :
1. **`Non échu` (`nonEchu`) :** `joursRetard <= 0`
2. **`0–30j` (`j0_30`) :** `1 <= joursRetard <= 30`
3. **`31–60j` (`j31_60`) :** `31 <= joursRetard <= 60`
4. **`61–90j` (`j61_90`) :** `61 <= joursRetard <= 90`
5. **`> 90j` (`plus90`) :** `joursRetard > 90`

- **Règles d'allocation :**
  - Pour une facture ayant des lignes d'échéancier actives non soldées (`com_facture_echeancier` avec `statut !== 'ANNULEE'`), `reliquat_tnd` est alloué sur les tranches ouvertes par ordre chronologique de `date_echeance` (la dernière tranche absorbant l'éventuel reliquat) afin de garantir une réconciliation au millime près ; en l'absence d'échéancier, la date de référence est `date_echeance || date_facture`.
  - Pour un impayé ouvert (`SUIVI_PIECE`), la date de référence est `date_rejet ?? date_echeance_piece ?? date_reglement`.
- **Invariant absolu :**
  `nonEchu + j0_30 + j31_60 + j61_90 + plus90 === creanceOuverteTnd` et `echuEnRetardTnd === j0_30 + j31_60 + j61_90 + plus90`.

---

### 8.3 Cockpit V1 — Dashboard Léger (`GET /api/clients/:id/dashboard`)

- **Paramètres de période :** `dateFrom` / `dateTo` (alias `date_from` / `date_to`, format `YYYY-MM-DD`, défaut exercice en cours `YYYY-01-01` à `YYYY-12-31`, rejet `400` si `dateFrom > dateTo`). Calcul automatique de la période précédente `N-1` (`previousDateFrom` / `previousDateTo`, gestion exacte du 29 février → 28 février).
- **Profil synthétique & `statutRisque` (`computeCustomerRiskStatus`) :**
  - `tauxUtilisationPlafond` = `(encoursConsommeMillimes * 1000n) / plafondCreditMillimes` arrondi à 1 décimale (`0` si plafond `<= 0`).
  - `alertePlafondNiveau` : `CRITICAL` si `encoursConsomme > plafondCredit` (`plafond > 0`), `WARNING` si `ratioPct >= 85`, sinon `NONE`.
  - Priorité de `statutRisque` :
    1. `IMPAYES_ACTIFS` si `impayesOuverts > 0` ou `customer.statut IN ('CONTENTIEUX', 'BLOQUE_RECOUVREMENT')`
    2. `PLAFOND_ATTEINT` si `alertePlafondNiveau === 'CRITICAL'`
    3. `SURVEILLANCE` si `alertePlafondNiveau === 'WARNING'` ou `echuEnRetard > 0`
    4. `SAIN` sinon.
- **6 KPIs synthétiques :**
  1. **CA Net période** (`caNetPeriodeTnd` = Factures validées HT − Avoirs validés HT sur la période, `caNetPeriodePrecedenteTnd`, `caVariationPct` ; `null` si hors scope `sales`).
  2. **Créance ouverte exigible** (`creanceOuverteTnd`).
  3. **Échu / En retard** (`echuEnRetardTnd` + sous-indicateur `dontImpayesTnd`).
  4. **Portefeuille en cours** (`portefeuilleEnCoursTnd`, `nbPiecesPortefeuille` ; `null` si hors scope `treasury`).
  5. **Plafond & Encours disponible** (`plafondCreditTnd`, `encoursConsommeTnd`, `encoursDisponibleTnd = max(0, plafond - consommé)`, `tauxUtilisationPlafond`, `encoursLiberationMode`).
  6. **Certificats RS en attente** (`rsEnAttenteTnd`, `nbCertificatsRsEnAttente` ; `null` si hors scope `treasury`).
- **5 Alertes actionnables (`alertes`) :**
  - `impayesOuverts` (`nb`, `montantTnd`) → clic ouvre *Trésorerie & Portefeuille → Portefeuille* filtré `IMPAYE`.
  - `blNonFactures` (`nb`, `montantEstimeTnd`) → clic ouvre *Cycle Ventes → Bons de Livraison* filtré `non facturés`.
  - `devisExpirantBientot` (`nb`, `montantTnd`, échéance dans les 7 prochains jours) → clic ouvre *Cycle Ventes → Devis*.
  - `certificatsRsEnAttente` (`nb`, `montantTnd`) → clic ouvre *Trésorerie & Portefeuille → Certificats RS* filtré `EN_ATTENTE`.
  - `alertePlafond` (`active`, `ratioPct`, `niveau: NONE | WARNING | CRITICAL`).
- **Activité récente (`activiteRecente`) & Compteurs d'onglets (`compteurs`) :**
  - Les **10 derniers événements** triés chronologiquement décroissant (`sortDate DESC, sortCreatedAt DESC`), formatés en `DocumentLinkItem` et filtrés selon `permissionsScope` (`sales` / `treasury`).
  - `compteurs` retourne le nombre exact d'éléments par onglet (`devis`, `commandes`, `bonsLivraison`, `factures`, `avoirs`, `reglements`, `portefeuille`, `certificatsRs`, ou `null` hors périmètre RBAC).

---

### 8.4 Organisation des Onglets en Lazy Loading Paginé (`/clients/:id`)

Chaque onglet ne déclenche ses requêtes paginées qu'à son activation (`enabled={activeTab === "..."}`) et respecte les filtres RBAC :

1. **Synthèse (`overview`) :** Balance Âgée en 5 tranches (cliquable vers les factures ouvertes / en retard) + fil d'activité récente (`DocumentReferenceLink`).
2. **Analyse & Performance (`analytics`, scope `sales`) :** graphiques et indicateurs issus de `GET /api/clients/:id/analytics`.
3. **Relevé de compte (`statement`, scope relevé) :** extrait chronologique paginé issu de `GET /api/clients/:id/statement` + filtres `dateFrom`/`dateTo` + bouton d'export PDF (`lang=fr|ar`).
4. **Cycle Ventes (`sales`, scope `sales`) :** sous-onglets *Devis*, *Commandes (BC)*, *Bons de Livraison (BL)* + filtre rapide *BL non facturés*.
5. **Facturation (`billing`, scope `billing`/`sales`) :** sous-onglets *Factures* (avec filtres rapides *Ouvertes* et *En retard*) et *Avoirs*.
6. **Trésorerie & Portefeuille (`treasury`, scope `treasury`) :** sous-onglets *Règlements*, *Portefeuille Chèques/Traites* (filtrable par statut) et *Certificats RS* (filtrable `ALL` / `EN_ATTENTE` / `RECU` / `ANNULE`).
   - **Règle métier actée (pas d'onglet principal « Bordereaux ») :** un bordereau de remise bancaire est un objet **multi-clients**. Il n'existe donc **aucun onglet principal « Bordereaux »** sur la Fiche Client 360° ; l'accès à un bordereau depuis la fiche client s'effectue exclusivement via un lien contextuel `DocumentReferenceLink` (`docType: "REMITTANCE"`) porté par les pièces du sous-onglet *Portefeuille*.
7. **Infos & Coordonnées (`profile`, `referentials:read` ou `customers:manage`) :** synthèse **strictement en lecture seule** (identité fiscale, attestation suspension TVA, paramètres financiers, coordonnées avec copie rapide et lien « Modifier la fiche » conditionné par `customers:manage`).

---

### 8.5 Relevé de Compte (`GET /api/clients/:id/statement`)

Construit par le helper pur `buildCustomerStatement` (`customer-receivables.ts`), trié chronologiquement croissant (`date ASC`, `sortOrder ASC`, `createdAt ASC`, `id ASC`) et paginé (`page >= 1`, `limit ∈ [1..500]`, défaut `50`) :

- **Règles de comptabilisation Débit / Crédit (6 types de mouvements `StatementMovementType`) :**
  - `FACTURE` → **Débit** = `net_a_payer_tnd` (factures validées uniquement).
  - `AVOIR` → **Crédit** = montant imputé de l'avoir validé.
  - `REGLEMENT` → **Crédit** = montant lettré sur factures (hors brouillons et annulés ; les avances non lettrées `solde_non_lettre_tnd > 0` hors statut `IMPAYE` sont isolées dans `avancesNonLettreesTnd`).
  - `REGULARISATION_IMPAYE` → **Crédit** = montant des régularisations actives sortantes (sans double comptage avec le règlement initial).
  - `REJET_IMPAYE` → **Débit** dépendant de `politique_impaye_appliquee` et du statut RS (`withholdingCertStatus`) :
    - En **`SUIVI_PIECE`** : Débit = `montant_encaisse_tnd` (la facture reste soldée, la pièce porte `reliquat_impaye_tnd`). Si la pièce est ensuite représentée et encaissée (`statut === 'ENCAISSE'`), une ligne **`ENCAISSEMENT_REPRESENTATION`** est inscrite au **Crédit** pour `montant_encaisse_tnd - regularisations_entrantes`.
    - En **`REOUVERTURE_FACTURE`** : si le certificat RS a le statut `RECU`, la part RS reste acquise au Crédit et seul `montant_encaisse_tnd` est contre-passé au Débit ; si la RS est absente ou `EN_ATTENTE` (annulée automatiquement → `ANNULE`), la totalité du lettrage annulé (`cancelledInvoiceAllocatedMillimes`) est contre-passée au Débit.
- **Report à nouveau (`dateFrom`) & Invariant de réconciliation :**
  - Lorsque `dateFrom` est fourni, tous les mouvements strictement antérieurs (`date < dateFrom`) sont cumulés algébriquement dans `soldeInitialTnd`, qui sert de point de départ au `soldeProgressifTnd` de chaque ligne.
  - Sans coupure `dateTo`, l'invariant algébrique garantit strictement :
    **`soldeFinalTnd === creanceOuverteActuelleTnd`** (`isReconciled === true`).

---

### 8.6 Cockpit V2 — Export PDF du Relevé de Compte (`GET /api/clients/:id/statement/pdf`)

Implémenté dans `apps/commercial-service/src/lib/client-statement-pdf.ts` (`PDFDocument` / `pdfkit`) :
- **Source unique de vérité :** consomme directement la sortie de `buildCustomerStatement` (aucun recalcul divergent par rapport à `GET /api/clients/:id/statement`).
- **Support bilingue (`lang=fr|ar`, défaut `fr`) :** libellés d'en-tête, types de mouvements, report à nouveau, totaux et mention *S.E.O.* adaptés à la langue demandée (avec mentions FR/AR lorsque `lang=ar`), et en-tête HTTP `Content-Disposition: inline; filename="releve-compte-{code}-{YYYY-MM-DD}.pdf"`.
- **Montant final en toutes lettres :** formaté via `amountToWordsTnd(absSoldeMillimes, lang)` (`@repo/domain` / `@repo/fiscal-tn`), avec mention explicite en cas de solde créditeur en faveur du client (`soldeFinal < 0`).
- **Encadré informatif « Pointage & Trésorerie » :** affiché dès que le portefeuille en cours, les certificats RS en attente ou les avances non lettrées sont `> 0`, en précisant explicitement que ces montants ne sont **pas additionnés au solde exigible**.
- **Pied de page légal :** mention *Sauf erreur ou omission (S.E.O.)* (AR : *ما عدا السهو أو الخطأ*) et pagination `Page X / Y` sur chaque page générée.

---

### 8.7 Cockpit V2 — Analytics & Comportement de Paiement (`GET /api/clients/:id/analytics`)

Paramètres : `period` (`12m` par défaut | `current_year` | `all`), `topLimit` (`1..20`, défaut `10`).

1. **Évolution mensuelle du CA Net (`evolutionCaMensuel`) :**
   - Fenêtre de **12 mois** (`12m` / `all` : 12 mois glissants se terminant au mois courant ; `current_year` : janvier à décembre de l'année en cours).
   - Pour chaque mois `YYYY-MM` : `caNetNTnd = SUM(factures validées HT) - SUM(avoirs validés HT)` comparé au même mois `N-1` (`caNetN1Tnd`), avec `nbFacturesN`, `nbAvoirsN`, totaux `totalCaNetNTnd`, `totalCaNetN1Tnd` et `variationPourcent` (`null` si `totalCaNetN1 <= 0`).
2. **Top Articles (`topArticles`) :**
   - Agrégation sur la période demandée (`12m`, `current_year` ou `all`) des lignes de factures validées **nettes des lignes d'avoirs validés** (`quantiteNette`, `caNetHtTnd`, `caNetTtcTnd`).
   - Seuls les articles ayant `caNetHt > 0` ou `quantiteNette > 0` sont retenus, triés par `caNetHt DESC` (puis `code ASC`), limités à `topLimit`, enrichis de `partCaPourcent` (arrondi à 1 décimale sur le total CA Net HT positif) et `derniereDateAchat`.
3. **Comportement de paiement & DSO réel (`comportementPaiement`) :**
   - Analyse des factures soldées (`reliquat = 0`) sur la période, disposant d'au moins un lettrage actif **sans pièce impayée non régularisée** (`paymentStatut === 'IMPAYE'` exclut la facture tant qu'elle n'est pas encaissée/régularisée).
   - **Date d'encaissement effectif d'une facture :** maximum des dates effectives de ses lettrages actifs (`max(regularizationDates)` si `REGULARISE`, sinon `dateEncaissement ?? dateReglement`).
   - **Formule exacte du DSO réel pondéré (`dsoReelJours`) :**
     $$\text{dsoReelJours} = \text{round}_{0.1}\!\left(\frac{\sum_{i} \max(0,\, \text{dateEffective}_i - \text{dateFacture}_i) \times \text{montantPayeMillimes}_i}{\sum_{i} \text{montantPayeMillimes}_i}\right)$$
   - **Comparaison au délai contractuel :** `delaiContractuelJours` issu de la modalité de paiement du client (`ref_modalite_paiement.nb_jours`, ou `null` si aucune modalité), `ecartDsoJours = round_0.1(dsoReelJours - delaiContractuelJours)`.
   - **Ponctualité & retard moyen :**
     - Facture à temps si `dateEffective - dateEcheance <= 0` → `tauxPaiementATempsPourcent = round_0.1((onTimeCount / nbFacturesAnalysees) * 100)`.
     - `retardMoyenJours` = moyenne des jours de retard (`> 0`) sur les seules factures payées en retard (`0` si toutes payées à temps).
   - **Seuil `nbFacturesAnalysees === 0` :** `dsoReelJours`, `ecartDsoJours`, `tauxPaiementATempsPourcent` et `retardMoyenJours` valent tous **`null`** (aucune division par zéro ni faux `0`).
   - **Incidents impayés 12 mois glissants :** `nbIncidentsImpayes12m = SUM(nb_rejets)` et `montantIncidentsImpayes12mTnd = SUM(montant_encaisse_tnd)` sur les 12 derniers mois.

---

### 8.8 Hors Périmètre V1/V2 Acté Explicitement

- Le **journal des relances**, les **promesses de paiement** et les **notes de recouvrement** sont explicitement hors périmètre du Cockpit Client 360° V1/V2 et restent rattachés à la tranche fonctionnelle dédiée **`05-dunning-recovery`** (qui réutilisera directement le helper mutualisé `customer-receivables.ts`).
