# Spécification Fonctionnelle & Technique — 07 : Gestion de Stock, CUMP & Couplage Ventes (`07-inventory-stock`)

- **Phase :** Phase 2 — Lot 1 (Cœur opérationnel Achats & Stock)
- **Services impactés :** `apps/api-gateway`, `apps/auth-service` (catalogue `Permission` module `INVENTORY`), `apps/commercial-service` (`commercial_db`), `apps/audit-service` (`audit_db`), `apps/erp-web`, `packages/events` (`@repo/events`)
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml)
- **Références architecture & métier :** [multi-tenant-isolation.md](../../../01-architecture/multi-tenant-isolation.md), [auth-security.md](../../../01-architecture/auth-security.md), [ui-i18n-theming.md](../../../01-architecture/ui-i18n-theming.md), [design-system.md](../../../01-architecture/design-system.md), [02-referentials/spec.md](../../phase-1-mvp/02-referentials/spec.md), [03-sales-flow/spec.md](../../phase-1-mvp/03-sales-flow/spec.md), [08-purchasing/spec.md](../08-purchasing/spec.md)

---

## 1. Objectif & Architecture Modulaire Backend

Fournir le moteur de **Gestion de Stock multi-dépôts** reposant sur un **Grand Livre de stock immuable** (`stk_mouvement`), une valorisation exacte au **CUMP (Coût Unitaire Moyen Pondéré)** au millime (`Decimal(15, 3)`), les **Transferts inter-dépôts**, les **Inventaires physiques**, ainsi que le **couplage 100 % rétrocompatible avec le cycle Ventes** (`03-sales-flow`).

Conformément à la règle [01-stack-conventions.md](../../../../.agent/rules/01-stack-conventions.md), `apps/commercial-service` implémente **4 nouveaux modules métier** dans `src/modules/<module>/`, chacun découpé strictement en **5 fichiers aux responsabilités inviolables** (`<module>.schema.ts`, `<module>.route.ts`, `<module>.controller.ts`, `<module>.service.ts`, `<module>.repository.ts`), complétés par un helper pur sans dépendance Prisma `src/lib/stock-cump.ts` :

| # | Module (`apps/commercial-service/src/modules/`) | Tables `commercial_db` | Responsabilité principale |
| :-: | :--- | :--- | :--- |
| 1 | `warehouses` | `stk_depot` | CRUD multi-dépôts par tenant, garantie d'unicité du dépôt par défaut (`est_defaut = true`), désactivation logique |
| 2 | `inventory` | `stk_stock_depot`, `stk_mouvement`, `stk_cloture_exercice`, `ref_article_service`, `ref_parametre_general` | Moteur interne de mouvements atomiques & CUMP, consultation des soldes/alertes, grand livre filtrable, mouvements manuels autorisés, contre-passations et clôture d'exercice (Lot 1B) |
| 3 | `stock-transfers` | `stk_transfert`, `stk_transfert_ligne`, `com_sequence_document` | Transferts inter-dépôts (`BROUILLON → VALIDE \| ANNULE`), sortie/entrée atomiques dans une transaction unique |
| 4 | `stock-inventories` | `stk_inventaire`, `stk_inventaire_ligne`, `com_sequence_document` | Inventaires physiques (`BROUILLON → EN_COURS → VALIDE \| ANNULE`), snapshot théorique, calcul et validation des écarts |

---

## 2. Règles Transversales Inviolables

### 2.1 Isolation Multi-Tenant Stricte
- Chaque table `stk_*` possède `tenant_id` (`UUID NOT NULL`) en tête de tous les index et contraintes d'unicité.
- `tenant_id`, `user_id` et `correlation_id` proviennent exclusivement des headers internes `x-tenant-id`, `x-user-id`, `x-correlation-id` injectés par `apps/api-gateway`.
- Toute référence étrangère (`depot_id`, `depot_source_id`, `depot_destination_id`, `article_id`) doit appartenir au même `tenant_id` (`404 Not Found` sans fuite d'existence sinon).

### 2.2 Précision Monétaire (Millimes) & Quantités
- Tous les coûts unitaires, CUMP et valeurs de stock sont stockés en `Decimal(15, 3)` (millimes exacts) et transmis en API sous forme de chaînes décimales à 3 décimales (`"125.500"`).
- Toutes les quantités sont stockées en `Decimal(12, 3)` (`"10.000"`, `"2.500"`).
- Tous les calculs CUMP et valorisations s'exécutent en arithmétique entière `BigInt` avec arrondi **Half-Up au millime** dans `src/lib/stock-cump.ts` (zéro `float` binaire).

### 2.3 Immuabilité du Grand Livre & Concurrence Atomique
- **Append-Only :** Aucune ligne de `stk_mouvement` ne peut être modifiée (`UPDATE`) ni supprimée (`DELETE`). Toute erreur se corrige par un mouvement compensatoire tracé (`AJUSTEMENT_ENTREE` / `AJUSTEMENT_SORTIE` ou contre-passation immuable `ANNULATION_SORTIE` / `ANNULATION_ENTREE` liée via `mouvement_origine_id`).
- **Verrouillage pessimiste :** Toute écriture de mouvement acquiert un verrou `SELECT ... FOR UPDATE` sur la ligne `(tenant_id, depot_id, article_id)` de `stk_stock_depot` (créée par `INSERT ... ON CONFLICT DO NOTHING` si absente) au sein d'une transaction ACID Prisma. Pour un transfert inter-dépôts, les deux lignes `(depot_source_id, article_id)` et `(depot_destination_id, article_id)` sont verrouillées dans un **ordre déterministe trié par `(depot_id, article_id)`** afin d'éliminer tout risque d'interblocage (*deadlock*).
- **Invariant de réconciliation :** À tout instant, pour tout triplet `(tenant_id, depot_id, article_id)` :
  $$\text{stk\_stock\_depot.qte\_physique} = \sum_{\text{sens}=\text{ENTREE}} \text{stk\_mouvement.quantite} - \sum_{\text{sens}=\text{SORTIE}} \text{stk\_mouvement.quantite}$$
  $$\text{stk\_stock\_depot.qte\_disponible} = \text{qte\_physique} - \text{qte\_reservee}$$

---

## 3. Paramétrage & Référentiels Stock

### 3.1 Paramètres Généraux Seedés (`ref_parametre_general`)
Deux paramètres sont seedés de manière **idempotente** (`upsert` sur `(tenant_id, code)`) pour chaque tenant :

| Code (`ref_parametre_general`) | Type (`GeneralParameterValueType`) | Valeur défaut | Valeurs autorisées / Rôle métier |
| :--- | :---: | :---: | :--- |
| `STOCK_NEGATIF_AUTORISE` | `STRING` | `BLOQUE` | `BLOQUE` \| `ALERTE` \| `AUTORISE`. Politique par défaut du tenant lorsqu'une sortie ferait passer `qte_physique < 0`. |
| `STOCK_RESERVATION_SUR_COMMANDE` | `BOOLEAN` | `true` | Active la réservation automatique (`qte_reservee`) sur les Commandes Clients (`com_commande`) pour les articles suivis en stock (`mode_gestion_stock !== 'NON_STOCKE'`). |

### 3.2 Extension Additive de `ref_article_service`
Quatre colonnes purement additives sont ajoutées à `ref_article_service` :

| Colonne | Type Prisma / SQL | Défaut DB | Règle métier |
| :--- | :--- | :--- | :--- |
| `mode_gestion_stock` | `StockManagementMode` (`NON_STOCKE`, `QUANTITE`, `SERIE`) | `NON_STOCKE` | Défaut non destructif pour préserver 100 % des articles existants et des tests `03-sales-flow`. En UI création (`apps/erp-web`), le formulaire pré-sélectionne `QUANTITE` si la nature de la famille est un bien matériel (`BIEN`, `MARCHANDISE`, `PRODUIT_FINI`, `MATERIEL`) et `NON_STOCKE` pour un service. En Lot 1, `SERIE` applique exactement les mêmes contrôles quantitatifs que `QUANTITE` (traçabilité unitaire activée au Lot 2). |
| `politique_stock_negatif` | `NegativeStockPolicy` (`HERITE_TENANT`, `BLOQUE`, `ALERTE`, `AUTORISE`) | `HERITE_TENANT` | Permet de surcharger la politique du tenant article par article. |
| `seuil_alerte_stock` | `Decimal(12, 3)?` | `null` | Seuil déclenchant l'indicateur visuel « Stock bas » (`qte_disponible <= seuil_alerte_stock`). Doit être `>= 0`. |
| `stock_securite` | `Decimal(12, 3)?` | `null` | Stock tampon de sécurité (informatif / réapprovisionnement). Doit être `>= 0`. |

#### RG-STK-01 : Résolution effective de la politique de stock négatif
Pour tout article dont `mode_gestion_stock !== 'NON_STOCKE'` lors d'une opération de sortie (`LIVRAISON`, `CONSOMMATION`, `RETOUR_FOURNISSEUR`, `TRANSFERT_SORTIE`, `ANNULATION_ENTREE`, `AJUSTEMENT_SORTIE`) :
1. Si `article.politique_stock_negatif !== 'HERITE_TENANT'` → `politique_effective = article.politique_stock_negatif`.
2. Sinon → `politique_effective = tenant_param('STOCK_NEGATIF_AUTORISE')` *(repli `BLOQUE` si absent)*.
3. Calcul du stock projeté : `stock_projete = stock_depot.qte_physique - quantite_sortie`.
4. Si `stock_projete < 0` :
   - **`BLOQUE` :** rejet atomique de la transaction avec **`409 Conflict` (`ERR-STK-INSUFFICIENT-STOCK`)** contenant dans `details` : `article_id`, `code_article`, `depot_id`, `qte_physique`, `qte_demandee`, `manquant`.
   - **`ALERTE` :** mouvement autorisé et persisté ; la réponse HTTP inclut un tableau `warnings: [{ code: "WARN-STK-NEGATIVE-STOCK", article_id, depot_id, stock_apres }]` et l'indicateur `alerte_stock_negatif = true` est propagé dans l'événement Kafka.
   - **`AUTORISE` :** mouvement autorisé silencieusement sans blocage ni alerte.
5. **Exception Inventaire physique (`INVENTAIRE_MOINS`) :** une régularisation d'inventaire ne peut jamais amener `qte_comptee < 0` (`qte_comptee >= 0` validé par Zod), donc `stock_apres >= 0` est toujours garanti.

### 3.3 Référentiel Dépôts (`stk_depot`)
- **Multi-dépôts par tenant :** `code` (normalisé `trim().toUpperCase()`, unique par `(tenant_id, code)`), `libelle_fr`, `libelle_ar?`, `adresse?`, `type_depot` (`PRINCIPAL | SAV | DEMO | TRANSIT | AUTRE`), `est_defaut` (`Boolean`), `statut` (`ActiveStatus`).
- **RG-STK-02 (Dépôt par défaut unique) :**
  - Chaque tenant dispose d'un **unique** dépôt avec `est_defaut = true`, garanti par un index unique partiel PostgreSQL :
    `CREATE UNIQUE INDEX uq_stk_depot_tenant_default ON stk_depot (tenant_id) WHERE est_defaut = true;`
  - Le script de seed idempotent crée automatiquement un dépôt `DEP-PRINCIPAL` (`libelle_fr: "Dépôt Principal"`, `libelle_ar: "المستودع الرئيسي"`, `type_depot: PRINCIPAL`, `est_defaut: true`) pour chaque tenant existant ou nouveau.
  - Promouvoir un autre dépôt actif comme dépôt par défaut (`PATCH /api/inventory/warehouses/:id/set-default`) bascule atomiquement l'ancien dépôt à `est_defaut = false` et le nouveau à `est_defaut = true`.
  - Impossible de désactiver (`INACTIF`) le dépôt par défaut courant tant qu'un autre dépôt actif n'a pas été désigné par défaut (`409 Conflict`, `ERR-STK-CANNOT-DEACTIVATE-DEFAULT-WAREHOUSE`), ni de supprimer physiquement un dépôt référencé par un mouvement ou un document.
  - Tous les formulaires métier (BL, BR, Factures directes, Transferts, Commandes) pré-sélectionnent automatiquement le dépôt par défaut (`est_defaut = true`) pour une saisie zéro friction.

---

## 4. Moteur Stock — Grand Livre, CUMP, Mouvements Manuels & Contre-Passation

### 4.1 Nomenclature Consolidée (`TypeMouvementStock` / `StockMovementType`) & Règle Automatique vs Manuel

Tout mouvement persisté dans `stk_mouvement` appartient strictement à l'un des **14 types consolidés** ci-dessous (7 `ENTREE`, 7 `SORTIE`).

> **Règle inviolable Automatique vs Manuel (`RG-STK-00`) :** Un mouvement classé **Automatique** est généré exclusivement par le workflow métier du document source correspondant et **ne peut jamais être saisi librement** depuis l'écran ou l'endpoint de mouvement manuel (`400 Bad Request`, `ERR-STK-AUTO-MOVEMENT-FORBIDDEN`). Seuls les 4 types **Manuel** (`INITIALISATION`, `CONSOMMATION`, `AJUSTEMENT_ENTREE`, `AJUSTEMENT_SORTIE`) sont autorisés en saisie manuelle.

| Type (`TypeMouvementStock`) | Sens | Mode | Recalcule le CUMP ? | Valorisation & Règles métier | Origine (`source_doc_type`) |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `INITIALISATION` | `ENTREE` | **Manuel** | **Oui** *(fixe le CUMP de départ)* | Reprise initiale au démarrage ERP / nouveau dépôt ; `cout_unitaire_tnd` **obligatoire** (`>= 0`) | `INITIALIZATION` |
| `ENTREE_ACHAT` | `ENTREE` | **Automatique** | **Oui** | Validation BR ou Facture fournisseur directe (prix unitaire net HT) | `GOODS_RECEIPT` \| `SUPPLIER_INVOICE` |
| `RETOUR_CLIENT` | `ENTREE` | **Automatique** | **Oui** | Validation Avoir client avec `reintegrer_stock = true` (réintègre au CUMP de sortie d'origine ou CUMP courant) | `CREDIT_NOTE` |
| `TRANSFERT_ENTREE` | `ENTREE` | **Automatique** | **Oui** | Validation Transfert inter-dépôts (entre au CUMP de sortie du dépôt source, recalcule le CUMP destination) | `STOCK_TRANSFER` |
| `INVENTAIRE_PLUS` | `ENTREE` | **Automatique** | **Oui** | Validation Inventaire physique (écart positif, valorisé au CUMP courant ou coût unitaire saisi si CUMP = 0) | `STOCK_INVENTORY` |
| `ANNULATION_SORTIE` | `ENTREE` | **Automatique** | **Oui** *(ou restitution exacte)* | Contre-passation d'une sortie ; réintègre au **`cout_unitaire_tnd` exact** du mouvement annulé (`mouvement_origine_id` obligatoire) | `REVERSAL` \| `DELIVERY_NOTE` \| `INVOICE` |
| `AJUSTEMENT_ENTREE` | `ENTREE` | **Manuel** | **Oui** | Correction manuelle positive (`stock:adjust`), `motif` obligatoire ; `cout_unitaire_tnd` obligatoire si `cump_tnd = 0` | `MANUAL_ADJUSTMENT` |
| `LIVRAISON` | `SORTIE` | **Automatique** | Non | Validation BL ou Facture client directe sans BL ; valorisé au CUMP courant, soumis à `RG-STK-01` | `DELIVERY_NOTE` \| `INVOICE` |
| `CONSOMMATION` | `SORTIE` | **Manuel** | Non | Usage interne / projet / SAV / démo ; `motif` obligatoire + `beneficiaire_ref` optionnel ; valorisé au CUMP courant, soumis à `RG-STK-01`, **exclu du CA et de la marge** | `CONSUMPTION` |
| `RETOUR_FOURNISSEUR` | `SORTIE` | **Automatique** | Non | Validation Avoir fournisseur avec `retour_stock = true` ; valorisé au CUMP courant, soumis à `RG-STK-01` | `SUPPLIER_CREDIT_NOTE` |
| `TRANSFERT_SORTIE` | `SORTIE` | **Automatique** | Non | Validation Transfert inter-dépôts ; valorisé au CUMP du dépôt source, soumis à `RG-STK-01` | `STOCK_TRANSFER` |
| `INVENTAIRE_MOINS` | `SORTIE` | **Automatique** | Non | Validation Inventaire physique (écart négatif) ; valorisé au CUMP courant (`qte_comptee >= 0`) | `STOCK_INVENTORY` |
| `ANNULATION_ENTREE` | `SORTIE` | **Automatique** | Non | Contre-passation d'une entrée ; valorisé au **CUMP courant** avec contrôle strict de `RG-STK-01` (`mouvement_origine_id` obligatoire) | `REVERSAL` |
| `AJUSTEMENT_SORTIE` | `SORTIE` | **Manuel** | Non | Correction manuelle négative (`stock:adjust`), `motif` obligatoire ; valorisé au CUMP courant, soumis à `RG-STK-01` | `MANUAL_ADJUSTMENT` |

### 4.2 Formule Exacte de Valorisation au CUMP (`RG-STK-03`)
À chaque mouvement de sens `ENTREE` d'une quantité $Q_{\text{entrée}} > 0$ au coût unitaire net HT $P_{\text{entrée}} \ge 0$ :

$$S_{\text{base}} = \max(0,\; \text{Stock}_{\text{avant}})$$

$$\text{CUMP}_{\text{nouveau}} = \frac{(S_{\text{base}} \times \text{CUMP}_{\text{avant}}) + (Q_{\text{entrée}} \times P_{\text{entrée}})}{S_{\text{base}} + Q_{\text{entrée}}}$$

- **Calcul exact en `BigInt` :** les quantités sont converties en millièmes d'unité (`q * 1000n`) et les prix en millimes (`p * 1000n`). Le quotient final est arrondi **Half-Up** au millime (`Decimal(15, 3)`).
- **Cas particulier stock négatif avant entrée :** si $\text{Stock}_{\text{avant}} < 0$, $S_{\text{base}} = 0$, donc $\text{CUMP}_{\text{nouveau}} = P_{\text{entrée}}$ (évite toute division par zéro ou CUMP aberrant/négatif).
- **Valeur totale du mouvement :** `valeur_totale_tnd = halfUpDiv(Q_milliemes * cout_unitaire_millimes, 1000n)`.
- **Sorties :** `cout_unitaire_tnd = stk_stock_depot.cump_tnd` (courant) ; `cump_apres_tnd = cump_avant` (inchangé).

### 4.3 Mouvements Manuels Autorisés (`POST /api/inventory/movements/manual`)
L'endpoint de saisie manuelle accepte **exclusivement** les 4 types manuels (`ManualStockMovementType`) et rejette tout type automatique avec **`400 Bad Request` (`ERR-STK-AUTO-MOVEMENT-FORBIDDEN`)** :

1. **`INITIALISATION` (`ENTREE`)** — permission `stock:adjust` :
   - Usage : reprise initiale des stocks au démarrage de l'ERP ou lors de l'ouverture d'un nouveau dépôt.
   - Champs obligatoires : `depot_id`, `article_id` (`mode_gestion_stock !== 'NON_STOCKE'`), `quantite > 0`, **`cout_unitaire_tnd` obligatoire** (`>= 0`, fixe le CUMP de départ ; rejet `400 Bad Request`, `ERR-STK-INIT-COST-REQUIRED` si absent). `motif` optionnel (défaut `"Initialisation stock"`).
   - **Rappel Modèle A :** jamais utilisé pour un report d'exercice au 1er janvier (voir section 6.3).
2. **`CONSOMMATION` (`SORTIE`)** — permission `stock:adjust` :
   - Usage : sortie pour usage interne, projet, SAV ou démonstration.
   - Champs obligatoires : `depot_id`, `article_id`, `quantite > 0`, `motif` (min 5 caractères). Champ optionnel : `beneficiaire_ref` (référence projet / technicien / client démo / ticket SAV).
   - Valorisé au **CUMP courant**, soumis à `RG-STK-01` (politique stock négatif), et **strictement exclu du chiffre d'affaires et de la marge commerciale**.
3. **`AJUSTEMENT_ENTREE` (`ENTREE`)** — permission `stock:adjust` :
   - Champs obligatoires : `depot_id`, `article_id`, `quantite > 0`, `motif` (min 5 caractères).
   - `cout_unitaire_tnd` optionnel si `cump_tnd > 0` (repli sur le CUMP courant), **obligatoire** si `cump_tnd === 0.000`. Recalcule le CUMP.
4. **`AJUSTEMENT_SORTIE` (`SORTIE`)** — permission `stock:adjust` :
   - Champs obligatoires : `depot_id`, `article_id`, `quantite > 0`, `motif` (min 5 caractères).
   - Valorisé au CUMP courant et soumis à `RG-STK-01`.

### 4.4 Contre-Passation Immuable (`mouvement_origine_id` — `POST /api/inventory/movements/:id/reverse`)
Conformément au principe *Append-Only*, un mouvement existant n'est jamais modifié ni supprimé : son annulation écrit un **mouvement miroir immuable** référençant le mouvement d'origine via **`mouvement_origine_id`** (FK nullable auto-référencée vers `stk_mouvement.id`, indexée).

- **RG-STK-04 (Unicité de contre-passation) :** Un mouvement ne peut être annulé **qu'une seule fois**. Toute tentative de seconde contre-passation sur un même `mouvement_origine_id` — ou sur un mouvement étant lui-même déjà une contre-passation (`ANNULATION_SORTIE` / `ANNULATION_ENTREE`) — est rejetée avec **`409 Conflict` (`ERR-STK-MOVEMENT-ALREADY-REVERSED`)**. Cette règle est également garantie en base par un index unique partiel `UNIQUE (tenant_id, mouvement_origine_id) WHERE mouvement_origine_id IS NOT NULL`.
- **Contre-passation d'une `SORTIE` → `ANNULATION_SORTIE` (`ENTREE`) :** réintègre exactement la quantité du mouvement annulé au **`cout_unitaire_tnd` exact du mouvement d'origine** (et non au CUMP courant s'il a évolué entre-temps) afin de restituer fidèlement la valeur sortie.
- **Contre-passation d'une `ENTREE` → `ANNULATION_ENTREE` (`SORTIE`) :** sort exactement la quantité du mouvement annulé, valorisée au **CUMP courant** du dépôt, avec application stricte de **`RG-STK-01`** (politique de stock négatif).
- **Distinction métier `ANNULATION_SORTIE` vs `RETOUR_CLIENT` :**
  - `ANNULATION_SORTIE` correspond à une **correction ou annulation opérationnelle** (ex. annulation d'un BL validé avant facturation, erreur de saisie de sortie) et est toujours liée au mouvement de sortie initial via `mouvement_origine_id`.
  - `RETOUR_CLIENT` correspond à un **retour matériel effectif post-livraison** formalisé par une **Facture d'Avoir Client** (`com_avoir` avec `reintegrer_stock = true`), dont le document source est `CREDIT_NOTE`.
- **Contrôle période verrouillée :** Toute création de mouvement ou contre-passation portant une `date_mouvement <= date_verrouillage_stock` (ou annulant un mouvement d'une période clôturée si la date d'effet est antérieure ou égale au verrou) est rejetée avec **`409 Conflict` (`ERR-STK-PERIOD-LOCKED`)**.

---

## 5. Transferts Inter-Dépôts (`stk_transfert`)

### 5.1 Machine à États
```mermaid
stateDiagram-v2
    [*] --> BROUILLON
    BROUILLON --> VALIDE : POST /validate (stock_transfer:validate)
    BROUILLON --> ANNULE : POST /cancel (stock_transfer:create)
    VALIDE --> [*]
    ANNULE --> [*]
```

### 5.2 Règles de Gestion (`RG-TRF`)
- **RG-TRF-01 :** `depot_source_id !== depot_destination_id` (`400 Bad Request`, `ERR-STK-TRANSFER-SAME-WAREHOUSE`). Les deux dépôts doivent être `ACTIF` et appartenir au même `tenant_id`.
- **RG-TRF-02 :** Numérotation : brouillon `BROUIL-TRF-<shortUuid>`, numéro séquentiel définitif `TRF-{YYYY}-{SEQ5}` attribué atomiquement à la validation via `com_sequence_document` (`document_type = STOCK_TRANSFER`).
- **RG-TRF-03 (Atomicité) :** Lors de `POST /api/inventory/transfers/:id/validate` :
  1. Vérifie que `date_transfert` appartient à un exercice fiscal `OPEN`.
  2. Vérifie que chaque ligne référence un article actif avec `mode_gestion_stock !== 'NON_STOCKE'` et `quantite > 0`.
  3. Dans une **transaction Prisma unique** :
     - Verrouille les lignes `stk_stock_depot` concernées par ordre trié `(depot_id, article_id)`.
     - Exécute `TRANSFERT_SORTIE` sur `depot_source_id` (applique `RG-STK-01` sur la source ; relève le `cump_source_tnd`).
     - Enregistre `cout_unitaire_tnd = cump_source_tnd` sur `stk_transfert_ligne`.
     - Exécute `TRANSFERT_ENTREE` sur `depot_destination_id` au coût `cump_source_tnd` (recalcule le CUMP destination selon `RG-STK-03`).
  4. Passe le statut à `VALIDE` (`validated_by`, `validated_at`) et publie `commercial.stock.transfer.validated`.
- Un transfert `VALIDE` est immuable (pour inverser un transfert validé, créer un transfert en sens inverse).

---

## 6. Inventaire Physique (`stk_inventaire`)

### 6.1 Machine à États
```mermaid
stateDiagram-v2
    [*] --> BROUILLON : Création + snapshot qte_theorique
    BROUILLON --> EN_COURS : Démarrage comptage / saisie qte_comptee
    EN_COURS --> VALIDE : POST /validate (stock_inventory:validate)
    BROUILLON --> ANNULE : POST /cancel
    EN_COURS --> ANNULE : POST /cancel
    VALIDE --> [*]
    ANNULE --> [*]
```

### 6.2 Règles de Gestion (`RG-INV`)
- **RG-INV-01 (Création & Snapshot) :** Un inventaire porte sur **un dépôt** (`depot_id` actif). Il peut cibler tous les articles stockés du dépôt (`portee = COMPLET`) ou une sélection explicite d'articles / famille (`portee = PARTIEL`). À la création, pour chaque article retenu, `qte_theorique` et `cump_reference_tnd` sont figés depuis `stk_stock_depot` (`0.000` si aucun mouvement préalable).
- **RG-INV-02 (Unicité d'inventaire ouvert) :** Un seul inventaire en statut `BROUILLON` ou `EN_COURS` est autorisé simultanément pour un même `(tenant_id, depot_id)` afin d'éviter les régularisations concurrentes contradictoires (`409 Conflict`, `ERR-STK-INVENTORY-ALREADY-OPEN`).
- **RG-INV-03 (Saisie & Calcul d'écart) :** En `BROUILLON` ou `EN_COURS`, l'utilisateur saisit `qte_comptee >= 0` (et `cout_unitaire_tnd` si écart positif sur un article à `cump_reference_tnd = 0`). L'écart est calculé automatiquement : `ecart = qte_comptee - qte_theorique` et `valeur_ecart_tnd = ecart * cout_valorisation`. Dès la première saisie, le statut passe automatiquement en `EN_COURS`.
- **RG-INV-04 (Validation & Mouvements) :** À `POST /api/inventory/inventories/:id/validate` :
  - Vérifie que toutes les lignes ont une `qte_comptee` renseignée (non nulle) (`400 Bad Request`, `ERR-STK-INVENTORY-INCOMPLETE`).
  - Vérifie que `date_inventaire` est dans un exercice fiscal `OPEN`.
  - Attribue le numéro définitif `INV-{YYYY}-{SEQ5}` via `com_sequence_document` (`STOCK_INVENTORY`).
  - Pour chaque ligne où `ecart !== 0` :
    - Si `ecart > 0` → génère `INVENTAIRE_PLUS` (`ENTREE`, quantité `ecart`, coût unitaire `cout_unitaire_tnd ?? cump_courant`, recalcule CUMP).
    - Si `ecart < 0` → génère `INVENTAIRE_MOINS` (`SORTIE`, quantité `|ecart|`, coût `cump_courant`).
  - Passe le statut à `VALIDE` et publie `commercial.stock.inventory.validated`.

### 6.3 Modèle A — Grand Livre Continu & Clôture d'Exercice (`stk_cloture_exercice` — Lot 1B)

L'ERP adopte le **Modèle A (Grand Livre continu + Clôture annuelle par snapshot)** pour concilier continuité opérationnelle et rigueur comptable :

- **Principe du Grand Livre continu :** `stk_mouvement` est un journal continu sur toute la durée de vie du tenant. **Aucun mouvement `INITIALISATION` n'est jamais recréé au 1er janvier** lors du passage d'un exercice `N` à `N+1`. Ce choix élimine tout risque de double comptage dans l'invariant $\sum \text{ENTREE} - \sum \text{SORTIE}$ et permet aux équipes de livrer et réceptionner dès le 2 janvier `N+1` pendant la finalisation de l'inventaire physique de fin d'exercice `N`.
- **Clôture annuelle & Snapshot immuable (`RG-STK-CLOT-01`) :**
  - Après validation de l'inventaire de fin d'exercice `N`, l'action de clôture d'exercice stock fige un **snapshot immuable** par `(tenant_id, exercice, depot_id, article_id)` dans la table **`stk_cloture_exercice`** contenant : `qte_cloture`, `cump_cloture_tnd` et `valeur_cloture_tnd` calculés au `31/12/N 23:59:59`.
  - Simultanément, la clôture positionne la date de verrouillage **`date_verrouillage_stock = 31/12/N`** pour le tenant.
  - **Verrouillage strict (`ERR-STK-PERIOD-LOCKED`) :** toute tentative de création d'un mouvement, de validation d'un document générant un mouvement ou de contre-passation avec une `date_mouvement <= date_verrouillage_stock` est rejetée atomiquement avec **`409 Conflict` (`ERR-STK-PERIOD-LOCKED`)**.
- **Lecture par exercice / période (`RG-STK-CLOT-02`) :**
  - Pour tout état de stock ou valorisation demandé sur un exercice `N+1` (ou une période `[date_debut, date_fin]` postérieure à la clôture `N`) :
    $$\text{Stock Initial}(N+1) = \text{stk\_cloture\_exercice}(N).\text{qte\_cloture}$$
    $$\text{Stock Final}(\text{période}) = \text{Stock Initial} + \sum_{\text{période}} \text{Entrées} - \sum_{\text{période}} \text{Sorties}$$
  - Pour le tout premier exercice du tenant (avant toute clôture), `Stock Initial = 0.000` (les reprises initiales étant enregistrées via `INITIALISATION`).
- **Jalon de livraison :** La table **`stk_cloture_exercice`**, l'action de clôture annuelle et le contrôle `date_verrouillage_stock` sont livrés en **Lot 1B** conjointement avec le module Inventaires physiques (`stock-inventories`), car la clôture s'enchaîne directement après la validation de l'inventaire de fin d'exercice. Le contrôle `ERR-STK-PERIOD-LOCKED` est intégré dès la couche moteur `inventory` (inactif tant que `date_verrouillage_stock IS NULL`).

---

## 7. Couplage Ventes ↔ Stock (Compatibilité Totale `03-sales-flow`)

Toutes les évolutions sur les tables `com_*` sont **100 % additives** et ne cassent aucun scénario existant de `03-sales-flow` (les articles existants avant migration reçoivent `mode_gestion_stock = NON_STOCKE` par défaut en base).

### 7.1 Réservation sur Commande Client (`com_commande`)
- **Champ additif :** `com_commande.depot_id` (`UUID?`, FK → `stk_depot`, pré-rempli automatiquement avec le dépôt par défaut du tenant à la création).
- **Activation :** contrôlée par `ref_parametre_general.STOCK_RESERVATION_SUR_COMMANDE` (**défaut `true`**).
- **Règle (`RG-VNT-STK-01`) :**
  - Si le paramètre est `true` et pour chaque ligne d'article ayant `mode_gestion_stock !== 'NON_STOCKE'` :
    - À la création (ou déblocage encours) d'une commande au statut `EN_COURS` : incrémente `stk_stock_depot.qte_reservee += qte_commandee` et recalcule `qte_disponible = qte_physique - qte_reservee`. **Non bloquant :** une commande client peut être créée même si `qte_disponible < 0` (la commande peut déclencher un réapprovisionnement achat ; seule la sortie physique sur BL/Facture applique `STOCK_NEGATIF_AUTORISE`).
    - À chaque livraison (validation d'un BL lié) ou facturation directe depuis la commande : décrémente `qte_reservee` du `min(qte_reservee_restante_ligne, qte_livree_ou_facturee)` (plancher `0.000`).
    - Au solde (`SOLDEE`) ou à l'annulation (`ANNULEE`) de la commande : libère le reliquat réservé non livré (`qte_commandee - qte_livree - qte_facturee_directe`, plancher `0.000`).

### 7.2 Sortie de Stock sur Bon de Livraison (`com_bon_livraison`)
- **Champs additifs :** `com_bon_livraison.depot_id` (`UUID?`, pré-rempli avec le dépôt par défaut du tenant), `com_bon_livraison.stock_mouvement_genere` (`Boolean @default(false)`).
- **Règle (`RG-VNT-STK-02`) :**
  - À la validation du BL (`POST /api/sales/delivery-notes/:id/validate`), si `type_document === 'BON_LIVRAISON'` (ou `PV_RECEPTION` contenant un article stocké) et `stock_mouvement_genere === false` :
    - Résout `depot_id` (celui du BL, sinon le dépôt par défaut du tenant).
    - Pour chaque ligne dont l'article a `mode_gestion_stock !== 'NON_STOCKE'` :
      - Applique `RG-STK-01` (politique stock négatif effective).
      - Génère un mouvement `LIVRAISON` (`SORTIE`, `quantite = qte_livree`, `cout_unitaire_tnd = cump_courant`, `source_doc_type = 'DELIVERY_NOTE'`, `source_doc_id = bl.id`, `source_doc_numero = bl.numero_bl`).
      - Si le BL est lié à une `com_commande`, décrémente `qte_reservee` correspondante.
    - Passe `stock_mouvement_genere = true`.
  - **Annulation d'un BL validé (avant facturation) :** si `stock_mouvement_genere === true`, génère atomiquement une contre-passation immuable **`ANNULATION_SORTIE`** (`ENTREE`, liée via **`mouvement_origine_id`** au mouvement `LIVRAISON` d'origine, valorisée au **`cout_unitaire_tnd` exact** du mouvement annulé, `source_doc_type = 'DELIVERY_NOTE'`, `motif = "Annulation BL <numero_bl>"`) et ré-incrémente `qte_reservee` si la commande source est toujours ouverte.

### 7.3 Sortie de Stock sur Facture Directe (`com_facture`) — Zéro Double Sortie
- **Champs additifs :** `com_facture.depot_id` (`UUID?`), `com_facture.stock_mouvement_genere` (`Boolean @default(false)`).
- **Règle (`RG-VNT-STK-03`) :**
  - À la validation de la facture (`POST /api/sales/invoices/:id/validate`), si `stock_mouvement_genere === false` :
    - Ne traite **exclusivement** que les lignes vérifiant **`bl_ligne_id IS NULL`** ET **`article.mode_gestion_stock !== 'NON_STOCKE'`**.
    - Toute ligne issue d'un BL (`bl_ligne_id IS NOT NULL`) est **strictement ignorée** par le moteur stock (sortie déjà exécutée lors de la validation du BL → **zéro double sortie**).
    - Pour les lignes directes éligibles : applique `RG-STK-01`, génère `LIVRAISON` (`source_doc_type = 'INVOICE'`), décrémente `qte_reservee` si issue d'une `com_commande`, et passe `stock_mouvement_genere = true`.
  - En cas d'annulation de validation (`cancel-validation` autorisée sur facture non lettrée/non immuable), si `stock_mouvement_genere === true`, génère la contre-passation **`ANNULATION_SORTIE`** (`ENTREE`, liée par `mouvement_origine_id` au coût d'origine exact) et remet `stock_mouvement_genere = false`.

### 7.4 Retour en Stock sur Avoir Client (`com_avoir`)
- **Champs additifs :**
  - `com_avoir.reintegrer_stock` (`Boolean @default(false)`) — décochée par défaut (avoir financier / remise).
  - `com_avoir.depot_id` (`UUID?`, FK → `stk_depot`) — obligatoire à la validation si `reintegrer_stock === true` (`400 Bad Request`, `ERR-STK-WAREHOUSE-REQUIRED`).
  - `com_avoir.stock_mouvement_genere` (`Boolean @default(false)`).
- **Règle (`RG-VNT-STK-04`) :**
  - Si `nature_avoir === 'FINANCIER'`, `reintegrer_stock` est forcé à `false` (un avoir purement financier ne réintègre pas de stock).
  - À la validation de l'avoir (`POST /api/sales/credit-notes/:id/validate`) lorsque `reintegrer_stock === true` et `stock_mouvement_genere === false` :
    - Pour chaque ligne ayant `article_id != null` et `article.mode_gestion_stock !== 'NON_STOCKE'` :
      - Détermine le coût unitaire de réintégration : CUMP de sortie d'origine retrouvé sur le mouvement `LIVRAISON` de la facture ou du BL source, ou à défaut le CUMP courant du dépôt.
      - Génère `RETOUR_CLIENT` (`ENTREE`, `quantite`, `cout_unitaire_tnd`, `source_doc_type = 'CREDIT_NOTE'`, `source_doc_id = avoir.id`, `source_doc_numero = avoir.reference_avoir`) et recalcule le CUMP.
    - Passe `stock_mouvement_genere = true`.
  - **Compatibilité `reouvrir_source_pour_refacturation` :** si l'avoir réouvre un BL ou une commande pour refacturation, l'utilisateur choisit explicitement `reintegrer_stock = true` (retour physique suivi d'une nouvelle livraison) ou `false` (simple refacturation administrative sans mouvement physique).

---

## 8. Modèle de Données Prisma Additif (`apps/commercial-service`)

### 8.1 Nouvelles Énumérations & Extension Additive
- **Extension de `SalesDocumentType` :** ajouter `STOCK_TRANSFER`, `STOCK_INVENTORY` *(ainsi que les 4 types Achats définis dans `08-purchasing/spec.md`)*.
- **Nouveaux Enums :**
  - `StockManagementMode` : `NON_STOCKE`, `QUANTITE`, `SERIE`
  - `NegativeStockPolicy` : `HERITE_TENANT`, `BLOQUE`, `ALERTE`, `AUTORISE`
  - `WarehouseType` : `PRINCIPAL`, `SAV`, `DEMO`, `TRANSIT`, `AUTRE`
  - `StockMovementType` *(alias domaine `TypeMouvementStock`)* : `INITIALISATION`, `ENTREE_ACHAT`, `RETOUR_CLIENT`, `TRANSFERT_ENTREE`, `INVENTAIRE_PLUS`, `ANNULATION_SORTIE`, `AJUSTEMENT_ENTREE`, `LIVRAISON`, `CONSOMMATION`, `RETOUR_FOURNISSEUR`, `TRANSFERT_SORTIE`, `INVENTAIRE_MOINS`, `ANNULATION_ENTREE`, `AJUSTEMENT_SORTIE`
  - `StockMovementDirection` : `ENTREE`, `SORTIE`
  - `StockSourceDocType` : `INITIALIZATION`, `GOODS_RECEIPT`, `SUPPLIER_INVOICE`, `SUPPLIER_CREDIT_NOTE`, `DELIVERY_NOTE`, `INVOICE`, `CREDIT_NOTE`, `STOCK_TRANSFER`, `STOCK_INVENTORY`, `CONSUMPTION`, `MANUAL_ADJUSTMENT`, `REVERSAL`
  - `StockTransferStatus` : `BROUILLON`, `VALIDE`, `ANNULE`
  - `StockInventoryScope` : `COMPLET`, `PARTIEL`
  - `StockInventoryStatus` : `BROUILLON`, `EN_COURS`, `VALIDE`, `ANNULE`

### 8.2 Tables Stock (`stk_*`)

#### `Warehouse` (`stk_depot`)
| Champ | Type SQL / Prisma | Contraintes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé |
| `code` | `VARCHAR(30)` | `NOT NULL`, normalisé `UPPER`, `UNIQUE (tenant_id, code)` |
| `libelle_fr` | `VARCHAR(150)` | `NOT NULL` |
| `libelle_ar` | `VARCHAR(150)` | Nullable |
| `adresse` | `TEXT` | Nullable |
| `type_depot` | `WarehouseType` | `NOT NULL`, défaut `PRINCIPAL` |
| `est_defaut` | `BOOLEAN` | `NOT NULL`, défaut `false` *(index unique partiel `WHERE est_defaut = true` par `tenant_id`)* |
| `statut` | `ActiveStatus` | `NOT NULL`, défaut `ACTIF` |
| Audit | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` | Obligatoires |

#### `StockLevel` (`stk_stock_depot`)
| Champ | Type SQL / Prisma | Contraintes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL` |
| `depot_id` | `UUID` | `NOT NULL`, FK → `stk_depot(id)` (`Restrict`) |
| `article_id` | `UUID` | `NOT NULL`, FK → `ref_article_service(id)` (`Restrict`) |
| `qte_physique` | `DECIMAL(12,3)` | `NOT NULL`, défaut `0.000` |
| `qte_reservee` | `DECIMAL(12,3)` | `NOT NULL`, défaut `0.000` |
| `qte_disponible` | `DECIMAL(12,3)` | `NOT NULL`, défaut `0.000` (`qte_physique - qte_reservee`) |
| `cump_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` |
| `derniere_entree_at` | `TIMESTAMPTZ` | Nullable |
| `derniere_sortie_at` | `TIMESTAMPTZ` | Nullable |
| `updated_at` | `TIMESTAMPTZ` | `@updatedAt` |
| Index / Unicité | `UNIQUE (tenant_id, depot_id, article_id)`, `INDEX (tenant_id, article_id)`, `INDEX (tenant_id, depot_id)` | Strict multi-tenant |

#### `StockMovement` (`stk_mouvement`) — Append-Only
| Champ | Type SQL / Prisma | Contraintes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL` |
| `depot_id` | `UUID` | `NOT NULL`, FK → `stk_depot(id)` (`Restrict`) |
| `article_id` | `UUID` | `NOT NULL`, FK → `ref_article_service(id)` (`Restrict`) |
| `type_mouvement` | `StockMovementType` | `NOT NULL` |
| `sens` | `StockMovementDirection` | `NOT NULL` (`ENTREE` \| `SORTIE`) |
| `quantite` | `DECIMAL(12,3)` | `NOT NULL`, `> 0` |
| `cout_unitaire_tnd` | `DECIMAL(15,3)` | `NOT NULL`, `>= 0` |
| `valeur_totale_tnd` | `DECIMAL(15,3)` | `NOT NULL` |
| `cump_apres_tnd` | `DECIMAL(15,3)` | `NOT NULL` |
| `stock_apres` | `DECIMAL(12,3)` | `NOT NULL` |
| `source_doc_type` | `StockSourceDocType` | `NOT NULL` |
| `source_doc_id` | `UUID` | Nullable (`INITIALIZATION`, `CONSUMPTION`, `MANUAL_ADJUSTMENT` peuvent être `null`) |
| `source_doc_numero` | `VARCHAR(40)` | Nullable |
| `mouvement_origine_id` | `UUID` | Nullable, FK auto-référencée → `stk_mouvement(id)` (`Restrict`) ; obligatoire sur `ANNULATION_SORTIE` et `ANNULATION_ENTREE` ; index unique partiel `UNIQUE (tenant_id, mouvement_origine_id) WHERE mouvement_origine_id IS NOT NULL` |
| `beneficiaire_ref` | `VARCHAR(150)` | Nullable (optionnel sur `CONSOMMATION` : projet, technicien, SAV, démo) |
| `motif` | `TEXT` | Nullable (obligatoire sur `CONSOMMATION`, `AJUSTEMENT_ENTREE`, `AJUSTEMENT_SORTIE`, `ANNULATION_SORTIE`, `ANNULATION_ENTREE`) |
| `date_mouvement` | `TIMESTAMPTZ` | `NOT NULL`, défaut `now()` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL`, défaut `now()` |
| `created_by` | `UUID` | `NOT NULL` |
| Index | `(tenant_id, depot_id, article_id, date_mouvement)`, `(tenant_id, article_id, date_mouvement)`, `(tenant_id, source_doc_type, source_doc_id)`, `(tenant_id, mouvement_origine_id)` | Strict multi-tenant |

#### `StockFiscalYearClosure` (`stk_cloture_exercice`) — Immuable (Lot 1B)
| Champ | Type SQL / Prisma | Contraintes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL` |
| `exercice` | `INT` | `NOT NULL` (ex. `2026`) |
| `depot_id` | `UUID` | `NOT NULL`, FK → `stk_depot(id)` (`Restrict`) |
| `article_id` | `UUID` | `NOT NULL`, FK → `ref_article_service(id)` (`Restrict`) |
| `qte_cloture` | `DECIMAL(12,3)` | `NOT NULL` |
| `cump_cloture_tnd` | `DECIMAL(15,3)` | `NOT NULL` |
| `valeur_cloture_tnd` | `DECIMAL(15,3)` | `NOT NULL` |
| `date_verrouillage_stock` | `DATE` | `NOT NULL` (ex. `2026-12-31`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL`, défaut `now()` |
| `created_by` | `UUID` | `NOT NULL` |
| Index / Unicité | `UNIQUE (tenant_id, exercice, depot_id, article_id)`, `INDEX (tenant_id, exercice)` | Strict multi-tenant, Append-Only |

#### `StockTransfer` (`stk_transfert`) & `StockTransferLine` (`stk_transfert_ligne`)
- **`stk_transfert` :** `id`, `tenant_id`, `numero_transfert` (`UNIQUE (tenant_id, numero_transfert)`), `has_legal_number` (`Boolean @default(false)`), `exercice_comptable` (`Int`), `depot_source_id`, `depot_destination_id`, `date_transfert` (`Date`), `statut` (`StockTransferStatus @default(BROUILLON)`), `notes?`, `validated_by?`, `validated_at?`, `cancelled_by?`, `cancelled_at?`, `motif_annulation?`, audit + `version_lock`.
- **`stk_transfert_ligne` :** `id`, `tenant_id`, `transfert_id` (FK `Cascade`), `ordre`, `article_id` (FK `Restrict`), `code_article_snapshot`, `designation_snapshot_fr`, `designation_snapshot_ar?`, `unite_code_snapshot`, `quantite` (`Decimal(12,3)`), `cout_unitaire_tnd` (`Decimal(15,3) @default(0.000)` — figé à la validation), `valeur_totale_tnd` (`Decimal(15,3) @default(0.000)`).

#### `StockInventory` (`stk_inventaire`) & `StockInventoryLine` (`stk_inventaire_ligne`)
- **`stk_inventaire` :** `id`, `tenant_id`, `numero_inventaire` (`UNIQUE (tenant_id, numero_inventaire)`), `has_legal_number` (`Boolean @default(false)`), `exercice_comptable` (`Int`), `depot_id`, `portee` (`StockInventoryScope @default(COMPLET)`), `date_inventaire` (`Date`), `statut` (`StockInventoryStatus @default(BROUILLON)`), `notes?`, `validated_by?`, `validated_at?`, `cancelled_by?`, `cancelled_at?`, `motif_annulation?`, audit + `version_lock`.
- **`stk_inventaire_ligne` :** `id`, `tenant_id`, `inventaire_id` (FK `Cascade`), `ordre`, `article_id` (FK `Restrict`), `code_article_snapshot`, `designation_snapshot_fr`, `designation_snapshot_ar?`, `unite_code_snapshot`, `qte_theorique` (`Decimal(12,3)`), `qte_comptee` (`Decimal(12,3)?`), `ecart` (`Decimal(12,3)?`), `cump_reference_tnd` (`Decimal(15,3)`), `cout_unitaire_tnd` (`Decimal(15,3)?`), `valeur_ecart_tnd` (`Decimal(15,3)?`), `UNIQUE (tenant_id, inventaire_id, article_id)`.

---

## 9. Matrice RBAC (`apps/auth-service`) & Navigation Croisée

### 9.1 Permissions Module `INVENTORY`
| Code (`ressource:action`) | Type | Module | Clé i18n | Rôle |
| :--- | :---: | :---: | :--- | :--- |
| `menu:inventory` | `MENU` | `INVENTORY` | `permissions.inventory.menuInventory` | Affichage du groupe menu « Stock & Inventaire » |
| `inventory:read` | `ACTION` | `INVENTORY` | `permissions.inventory.read` | Lecture dépôts, états de stock, grand livre, transferts et inventaires |
| `warehouse:manage` | `ACTION` | `INVENTORY` | `permissions.inventory.warehouseManage` | Création, édition, désactivation des dépôts et changement du dépôt par défaut |
| `stock:adjust` | `ACTION` | `INVENTORY` | `permissions.inventory.stockAdjust` | Enregistrement d'un mouvement manuel autorisé (`INITIALISATION`, `CONSOMMATION`, `AJUSTEMENT_ENTREE`, `AJUSTEMENT_SORTIE`) et contre-passation contrôlée |
| `stock_transfer:create` | `ACTION` | `INVENTORY` | `permissions.inventory.stockTransferCreate` | Création, modification et annulation de brouillons de transfert |
| `stock_transfer:validate` | `ACTION` | `INVENTORY` | `permissions.inventory.stockTransferValidate` | Validation définitive d'un transfert inter-dépôts |
| `stock_inventory:create` | `ACTION` | `INVENTORY` | `permissions.inventory.stockInventoryCreate` | Création, saisie des comptages et annulation d'un inventaire |
| `stock_inventory:validate` | `ACTION` | `INVENTORY` | `permissions.inventory.stockInventoryValidate` | Validation définitive d'un inventaire et génération des mouvements d'écart |

### 9.2 Types `DocumentReferenceLink`
- `STOCK_TRANSFER` → `/inventory/transfers/:id` (`inventory:read`, `stock_transfer:create`, `stock_transfer:validate`)
- `STOCK_INVENTORY` → `/inventory/inventories/:id` (`inventory:read`, `stock_inventory:create`, `stock_inventory:validate`)
- Dans le Grand Livre `stk_mouvement`, la colonne « Document source » rend un `<DocumentReferenceLink>` cliquable vers le BL, la Facture, l'Avoir, le BR, le Transfert ou l'Inventaire d'origine selon les permissions de l'utilisateur.

---

## 10. Spécifications UX / UI (`apps/erp-web`)

Toutes les pages respectent strictement [06-ui-i18n-theming.md](../../../../.agent/rules/06-ui-i18n-theming.md) (zéro texte en dur, propriétés logiques Tailwind `ms-*`/`me-*`/`text-start`/`text-end`, `dir="ltr"` + `tabular-nums` sur quantités, CUMP et numéros, tokens sémantiques Light/Dark, `<Label required />` aligné 1:1 avec Zod + légende `* Champs obligatoires` / `* حقول إلزامية`).

- **Routes principales :**
  - `/inventory/stock` : Vue « État des stocks » (filtres par dépôt, famille, exercice/période, statut alerte `Stock bas` / `Rupture` / `Négatif`, KPIs valeur totale stock au CUMP en TND, action rapide « Mouvement manuel » limitée aux 4 types manuels autorisés : `INITIALISATION`, `CONSOMMATION`, `AJUSTEMENT_ENTREE`, `AJUSTEMENT_SORTIE`).
  - `/inventory/movements` : Grand Livre des mouvements `stk_mouvement` (filtres date, dépôt, article, type de mouvement, liens cliquables `DocumentReferenceLink` vers les pièces sources, affichage du lien `mouvement_origine_id` sur les contre-passations et action « Contre-passer » soumise à `stock:adjust`).
  - `/inventory/warehouses` : CRUD Dépôts avec badge « Par défaut » et action « Définir par défaut ».
  - `/inventory/transfers` & `/inventory/transfers/:id` : Liste et workspace Transfert inter-dépôts (grille clavier-first, affichage en temps réel du stock disponible sur le dépôt source).
  - `/inventory/inventories` & `/inventory/inventories/:id` : Liste et workspace Inventaire physique (saisie rapide au clavier colonne `Qté comptée`, surlignage instantané des écarts positifs/négatifs et valorisation totale de l'écart).
- **Évolutions UI sur écrans existants :**
  - Fiche Article (`/referentials/catalog`) : onglet/section « Stock » avec `mode_gestion_stock`, `politique_stock_negatif`, `seuil_alerte_stock`, `stock_securite`.
  - BL, Facture directe, Commande : sélecteur `Dépôt` pré-rempli avec le dépôt par défaut ; affichage d'un indicateur stock disponible par ligne.
  - Avoir Client : case à cocher `Réintégrer en stock` (décochée par défaut, masquée/désactivée si `nature_avoir === 'FINANCIER'`) + sélecteur conditionnel `Dépôt de réintégration` (`<Label required />` dynamique).

---

## 11. Hors Périmètre Explicite du Lot 1 (Réservé au Lot 2)

Les capacités suivantes sont volontairement exclues du Lot 1 mais anticipées dans le schéma (`StockManagementMode.SERIE`) :
- Traçabilité unitaire par **Numéro de Série (`SERIE`)** (scan / affectation de numéros de série uniques à l'entrée et à la sortie, garantie SAV).
- Gestion par **Lots et Dates Limites de Consommation (`LOT` / DLC / FEFO)**.
- Valorisation des frais d'approche import (*Landed Cost*) dans le CUMP (voir `08-purchasing/spec.md`).
