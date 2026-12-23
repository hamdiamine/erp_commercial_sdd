# Spécification Fonctionnelle & Technique — 03 : Flux Ventes (`03-sales-flow`)

- **Phase :** Phase 1 (MVP — Itération 6A)
- **Services impactés :** `apps/api-gateway`, `apps/auth-service` (catalogue `Permission`), `apps/commercial-service` (`commercial_db`), `apps/audit-service` (`audit_db`), `apps/erp-web`, `packages/fiscal-tn` (`@repo/fiscal-tn`), `packages/events` (`@repo/events`)
- **Contrats associés :** [openapi-erp-v1.yaml](../../../04-contracts/openapi-erp-v1.yaml), [kafka-events.yaml](../../../04-contracts/kafka-events.yaml), [test-vectors-fiscal.json](../../../04-contracts/test-vectors-fiscal.json)
- **Références architecture & métier :** [multi-tenant-isolation.md](../../../01-architecture/multi-tenant-isolation.md), [auth-security.md](../../../01-architecture/auth-security.md), [ui-i18n-theming.md](../../../01-architecture/ui-i18n-theming.md), [design-system.md](../../../01-architecture/design-system.md), [tn-tax-engine.md](../../../02-domain-rules/tn-tax-engine.md), [02-referentials/spec.md](../02-referentials/spec.md), [glossary-tn.md](../../../00-constitution/glossary-tn.md)

---

## 1. Objectif & Architecture Modulaire Backend

Fournir la tranche verticale cœur métier **Flux Ventes** multi-tenant couvrant l'intégralité du cycle commercial tunisien (`Devis → Commande → [Bon de Livraison / PV de Réception] → Facture → Avoir`), adossée à 100 % sur les référentiels implémentés dans [02-referentials/spec.md](../02-referentials/spec.md) et le schéma Prisma réel de `apps/commercial-service/prisma/schema.prisma`, ainsi que sur le moteur fiscal pur **`@repo/fiscal-tn`**.

Conformément à la règle [01-stack-conventions.md](../../../../.agent/rules/01-stack-conventions.md), `apps/commercial-service` implémente strictement **6 nouveaux modules métier** dans `src/modules/<module>/`, chacun découpé en **5 fichiers aux responsabilités inviolables** (`<module>.schema.ts`, `<module>.route.ts`, `<module>.controller.ts`, `<module>.service.ts`, `<module>.repository.ts`) :

| # | Module (`apps/commercial-service/src/modules/`) | Tables `commercial_db` | Responsabilité principale |
| :-: | :--- | :--- | :--- |
| 1 | `sales-pricing` | *(lecture référentiels `ref_*`)* | Résolution tarifaire & fiscale déterministe à `date_document`, plafonds de remise, éléments liés |
| 2 | `sales-quotes` | `com_devis`, `com_devis_ligne`, `com_sequence_document` | Devis clients, versioning `v1..vN`, validation/rejet, expiration, génération `ref_fiche_tarif`, conversion en commande (`1:N`) ou facture directe, PDF |
| 3 | `sales-orders` | `com_commande`, `com_commande_ligne`, `com_sequence_document` | Commandes clients, blocage encours & déblocage tracé, détection doublons articles, solde/annulation hiérarchique, recalcul encours client |
| 4 | `sales-delivery-notes` | `com_bon_livraison`, `com_bon_livraison_ligne`, `com_facture_bl`, `com_sequence_document` | Bons de Livraison (`BON_LIVRAISON`) & PV de Réception (`PV_RECEPTION`), livraisons partielles/totales, BL directs, annulation contrôlée, PDF valorisé / non valorisé |
| 5 | `sales-invoices` | `com_facture`, `com_facture_ligne`, `com_facture_bl`, `com_echeancier_paiement`, `com_sequence_document` | Factures légales TN (directes, depuis Devis, depuis Commande ou consolidées depuis 1..N BL), option `valant_bl`, numérotation continue sans trou par exercice, prix verrouillés, pénalités AST, échéancier, montant en lettres FR/AR, PDF légal |
| 6 | `sales-credit-notes` | `com_avoir`, `com_avoir_ligne`, `com_avoir_facture`, `com_sequence_document` | Avoirs `FULL`/`PARTIAL` (quantité ou financier), rattachement 1..N factures, remboursement timbre fiscal, lettrage & impact encours, PDF |

### 1.1 Dualité Matériel vs Services (Zéro Friction) & Paramètres Généraux

Le **Bon de Livraison (BL) / PV de Réception** est **optionnel par défaut** afin de préserver une ergonomie zéro friction pour les entreprises de services et les ventes comptoir : les flux directs `Commande → Facture` et `Facture directe` restent 100 % fonctionnels.

Deux paramètres généraux sont seedés de manière idempotente dans `ref_parametre_general` pour chaque tenant :

| Code (`ref_parametre_general`) | Type | Défaut | Rôle métier |
| :--- | :---: | :---: | :--- |
| `BL_IMPRESSION_VALORISEE_DEFAUT` | `BOOLEAN` | `false` | Valeur par défaut du champ `imprimer_valorise` à la création d'un BL (impression **non valorisée** par défaut pour le transport/chauffeur). |
| `BL_OBLIGATOIRE_POUR_BIENS` | `BOOLEAN` | `false` | Si activé (`true`) par un tenant négoce, bloque la facturation directe sans BL (`400 Bad Request`, `ERR-FAC-BL-REQUIRED-FOR-GOODS`) pour tout article dont la famille (`ref_famille_article.nature`) ou le type (`ref_article_service.type_article`) correspond à un **bien matériel** (`BIEN` / `MARCHANDISE` / `PRODUIT_FINI` / `MATERIEL`). Les prestations de services restent facturables directement sans BL. |

Le document `com_bon_livraison` supporte deux modes (`type_document`) :
- **`BON_LIVRAISON` (Matériel / Biens) :** active les champs logistiques (`adresse_livraison`, `transporteur`, `immatriculation_vehicule`, `nom_chauffeur`) et le champ optionnel `numero_serie_lot` par ligne. Titre PDF : *« Bon de Livraison » / « وصل تسليم »*.
- **`PV_RECEPTION` (Services / Projets) :** masque les champs logistiques/transport (non requis) et génère un PDF intitulé *« Procès-Verbal de Réception » / « محضر استلام »*.

#### Matrice des 4 parcours commerciaux pris en charge

| Parcours | Profil d'activité | Chaîne commerciale | Type BL |
| :--- | :--- | :--- | :---: |
| **Parcours 1 — Négoce complet** | Vente de matériel/biens avec commande | `Devis → Commande → 1..N BL (partiels ou total) → Facture consolidée → Avoir` | `BON_LIVRAISON` |
| **Parcours 2 — Négoce direct / comptoir** | Livraison directe sans commande préalable | `BL direct → Facture (1..N BL) → Avoir` | `BON_LIVRAISON` |
| **Parcours 3 — Services / Vente directe sans BL** | Prestations, abonnements, ventes comptoir | `Devis → Facture directe`, `Devis → Commande → Facture directe` ou `Facture directe` (avec option `valant_bl`) | *(aucun)* |
| **Parcours 4 — Services / Projets à jalons** | Prestations avec réception formelle client | `Devis → Commande → 1..N PV de Réception → Facture consolidée → Avoir` | `PV_RECEPTION` |

---

## 2. Règles Transversales Inviolables

### 2.1 Isolation Multi-Tenant Stricte
- Chaque table commerciale (`com_*`) porte une colonne `tenant_id` (`UUID NOT NULL`) placée en tête de chaque index et contrainte d'unicité.
- `tenant_id`, `user_id` et `correlation_id` proviennent exclusivement des headers internes `x-tenant-id`, `x-user-id` et `x-correlation-id` injectés par `apps/api-gateway`.
- Toute entité référencée (`client_id`, `article_id`, `tva_id`, `modalite_paiement_id`, `formule_penalite_id`, `motif_id`, `devis_id`, `commande_id`, `bon_livraison_id`, `facture_id`) doit appartenir au **même `tenant_id`** (`404 Not Found` sans fuite d'existence sinon).

### 2.2 Précision Fiscale Tunisienne (`@repo/fiscal-tn`) & Zéro Float
- Tous les montants en TND sont stockés en `Decimal(15, 3)` (millimes exacts) et transmis en API sous forme de chaînes décimales à 3 décimales (`"1250.500"`).
- Tous les calculs fiscaux (Brut HT, Remise ligne `PERCENT`/`FIXED`, Net HT, FODEC, Assiette TVA, ventilation TVA agrégée par taux, Suspension TVA, Timbre fiscal, Net à payer TTC, symétrie des Avoirs) s'exécutent **exclusivement** via `calculateDocumentTotals` de **`@repo/fiscal-tn`** (arithmétique entière `BigInt`, arrondi *Half-Up*).
- **Zéro écart Front / Back :** `apps/erp-web` et `apps/commercial-service` appellent la même fonction pure `@repo/fiscal-tn`.
- **Profil fiscal de la Commande (`com_commande`) et du Bon de Livraison (`com_bon_livraison`) :** ni la commande ni le BL ne sont soumis au timbre fiscal (`stamp_duty_applied = false`, `accounting_sign = 1`). La commande utilise le profil fiscal `QUOTE` de `@repo/fiscal-tn`, et le Bon de Livraison / PV de Réception utilise le profil fiscal natif **`DELIVERY_NOTE`** de `@repo/fiscal-tn`.
- **Montant en toutes lettres (FR & AR) :** fourni par une fonction pure déterministe `amountToWordsTnd(millimes, locale: "fr" | "ar")` dans `@repo/fiscal-tn` (ex. `1250500` → `"Mille deux cent cinquante dinars et cinq cents millimes"` / `"ألف ومئتان وخمسون ديناراً وخمسمئة مليم"`), persisté sur `com_facture` et `com_avoir` à la validation.

### 2.3 Cohérence Exercice Fiscal & Numérotation Continue Sans Trou
- Avant toute validation de Bon de Livraison, Facture ou Avoir, `commercial-service` vérifie auprès du contexte d'exercice fiscal que `date_document` (`date_livraison`, `date_facture`, `date_avoir`) appartient à un exercice au statut `OPEN` (`start_date <= date_document <= end_date`) du `tenant_id` courant (`400 Bad Request`, `ERR-SALES-FISCAL-YEAR-CLOSED` sinon).
- **Séquence atomique sans trou (`com_sequence_document`) :**
  - Table dédiée avec clé unique `(tenant_id, document_type, exercice)` verrouillée par `SELECT ... FOR UPDATE` dans la même transaction ACID que l'écriture du document.
  - **Devis & Commandes :** numéro attribué dès la création (`DEV-{YYYY}-{SEQ5}`, `CMD-{YYYY}-{SEQ5}`).
  - **Bons de Livraison, Factures & Avoirs :** en état `BROUILLON` / `EN_COURS` / `A_VALIDER`, le document reçoit un identifiant temporaire non séquentiel (`BROUIL-BL-<shortUuid>`, `BROUIL-FAC-<shortUuid>`, `BROUIL-AV-<shortUuid>`). Le **numéro légal séquentiel continu sans trou** (ex. `BL-2026-00001`, `FAC-2026-00001`, `AV-2026-00001`, ou format paramétrable via `ref_parametre_general` clés `DELIVERY_NOTE_NUMBER_FORMAT`, `INVOICE_NUMBER_FORMAT`, `CREDIT_NOTE_NUMBER_FORMAT`, réinitialisé automatiquement à `00001` à chaque nouvel exercice comptable) est attribué **exclusivement lors de la validation définitive**. Ainsi, l'abandon ou le rejet d'un brouillon ne crée jamais de rupture de séquence légale.

### 2.4 Snapshot Immuable & Concurrence Optimiste
- À la validation d'un document (`VALIDE` sur Devis, création/validation Commande, `VALIDE` sur BL/PV, `VALIDEE` sur Facture, `VALIDE`/`LETTRE` sur Avoir), toutes les données référentielles sensibles sont figées en **snapshot immuable** :
  - `client_snapshot_json` : `code_client`, `raison_sociale`, `type_client`, `matricule_fiscal`, `registre_rne`, `adresse`, `email_facturation`, `telephone`, profil fiscal (`exonere_tva`, `fodec_exempt`, `stamp_duty_exempt`, `vat_suspension_cert_number`, `vat_suspension_po_ref`, `vat_suspension_valid_from`, `vat_suspension_valid_until`).
  - `tenant_snapshot_json` (BL/PV, Factures & Avoirs) : `company_name`, `tax_id` (MF), `rne_number`, `bank_rib`, `address`, `logo_url`.
  - Colonnes snapshot par ligne : `code_article_snapshot`, `designation_snapshot_fr`, `designation_snapshot_ar`, `unite_code_snapshot`, `tva_code_snapshot`, `taux_tva_theorique`, `taux_tva_effectif`.
- Toute mutation `PATCH` contrôle `version_lock` (`409 Conflict`, `ERR-CONCURRENCY-CONFLICT` en cas de version obsolète).

---

## 3. Cascade Déterministe de Résolution Tarifaire & Fiscale (`sales-pricing`)

Cette cascade s'appuie **strictement sur les tables et colonnes existantes** dans `apps/commercial-service/prisma/schema.prisma` (aucune référence à un champ inexistant tel que `article.prix_unitaire_ht`). Elle est exposée via `POST /api/sales/pricing/resolve` et exécutée en interne par `sales-quotes`, `sales-orders` et `sales-invoices`.

### 3.1 Entrées de résolution
- `client_id` (`UUID`, `ref_client` actif du tenant)
- `article_id` (`UUID`, `ref_article_service` actif du tenant)
- `date_document` (`YYYY-MM-DD`)
- `quantite` (`DecimalQuantityString` > `0`)

### 3.2 Algorithme de résolution du Prix Unitaire HT & Remise par défaut

#### Étape A — Priorité 1 : Fiche Tarifs & Paliers (`ref_fiche_tarif` + `ref_fiche_tarif_ligne`)
Rechercher dans `ref_fiche_tarif` (`tenant_id = :tenant_id`, `statut = ACTIVE`, `date_debut <= :date_document`, `date_fin >= :date_document`) possédant une ligne `ref_fiche_tarif_ligne` où `article_id = :article_id` et `qte_min <= :quantite <= qte_max`, selon l'ordre strict de priorité :
1. **`CLIENT` / `CONTRAT` :** `portee IN ('CLIENT', 'CONTRAT') AND client_id = :client.id` *(source retournée : `FICHE_CLIENT`)*
2. **`CATEGORIE_CLIENT` :** `portee = 'CATEGORIE_CLIENT' AND categorie_client_id = :client.categorie_client_id` *(source : `FICHE_CATEGORIE`)*
3. **`GLOBAL` :** `portee = 'GLOBAL'` *(source : `FICHE_GLOBAL`)*

*(En cas de plusieurs fiches actives de même portée couvrant la date, la plus récemment démarrée `date_debut DESC`, puis `updated_at DESC`, l'emporte.)*
- Si une ligne est trouvée : on retient `prix_unitaire_ht` et `taux_remise_pct` de `ref_fiche_tarif_ligne` (ainsi que `tarif_source_id = fiche_tarif.id`).

#### Étape B — Priorité 2 : Tarification Historisée (`ref_tarification` + `ref_tarification_periode`)
Si aucune Fiche Tarif active ne correspond (ou systématiquement en complément pour résoudre `tva_id` si la Priorité 1 a fourni le prix) :
1. **Résolution de l'entité d'indexation via `ref_secteur_zone.path` :**
   - Si `article.type_entite_indexation_id !== null` :
     - Extraire la liste ordonnée des UUID ancêtres contenus dans `client.secteur_zone.path` (format `/<id_racine>/.../<id_courant>/`).
     - Rechercher parmi ces nœuds du même `tenant_id` le nœud `ancestor` tel que `ancestor.type_entite_id === article.type_entite_indexation_id`. Soit `entite_index_id = ancestor?.id ?? null`.
   - Si `article.type_entite_indexation_id === null` : `entite_index_id = null`.
2. **Recherche de la période active à `date_document` :**
   Dans `ref_tarification` (`tenant_id = :tenant_id`, `article_id = :article_id`, `statut = ACTIF`) jointe à `ref_tarification_periode` (`date_debut <= :date_document AND (date_fin IS NULL OR date_fin >= :date_document)`), évaluer dans l'ordre strict :
   1. `secteur_zone_id = :entite_index_id` ET `categorie_client_id = :client.categorie_client_id` *(si `entite_index_id != null` → source `TARIF_ENTITE_CAT`)*
   2. `secteur_zone_id = :entite_index_id` ET `categorie_client_id IS NULL` *(si `entite_index_id != null` → source `TARIF_ENTITE`)*
   3. `secteur_zone_id IS NULL` ET `categorie_client_id = :client.categorie_client_id` *(source `TARIF_CAT`)*
   4. `secteur_zone_id IS NULL` ET `categorie_client_id IS NULL` *(tarif global de l'article → source `TARIF_GLOBAL`)*
3. Si aucun prix n'est trouvé en Étape A ni en Étape B :
   - En Devis/Commande : le endpoint retourne `prix_resolu = false`, `prix_unitaire_ht = null`, `tarif_source = "MANUEL"` (saisie manuelle permise si non verrouillé).
   - En Facturation si `article.prix_verrouille_facture === true` : rejet `400 Bad Request` (`ERR-SALES-NO-ACTIVE-PRICE`).

### 3.3 Résolution Fiscale (TVA, Suspension, FODEC, Timbre) & Contrôles Référentiels
- **TVA applicable (`ref_tva`) :**
  1. `tva_id` de la `ref_tarification_periode` résolue à l'Étape B (si trouvée) ;
  2. Repli sur `ref_famille_article.tva_defaut_id` de la famille de l'article (`article.famille.tva_defaut`).
  - Conversion du taux pour `@repo/fiscal-tn` : `vat_rate_bps = Math.round(Number(ref_tva.taux) * 100)` (via arithmétique décimale exacte `BigInt`, ex. `19.00` → `1900`).
- **Profil fiscal du client (`ref_client` → `@repo/fiscal-tn`) :**
  - Si `client.exonere_tva === true` : construction de `customer.vat_suspension = { certificate_number: client.vat_suspension_cert_number, purchase_order_ref: client.vat_suspension_po_ref ?? undefined, valid_from: formatIso(client.vat_suspension_valid_from), valid_until: formatIso(client.vat_suspension_valid_until) }`.
    - `@repo/fiscal-tn` évalue `valid_from <= date_document <= valid_until` :
      - Si `VALID` : TVA effective = `0 %`, TVA théorique et TVA suspendue tracées.
      - Si `EXPIRED` ou `NOT_YET_VALID` : TVA théorique appliquée automatiquement (`applied = false`) + retour d'un avertissement explicite `vat_suspension_warning` à l'UI.
  - Si `client.exonere_tva === false` : `customer.vat_suspension = null` (régime assujetti normal).
- **FODEC :** `fodec_applicable = article.soumis_fodec` ; `customer.fodec_exempt = client.fodec_exempt` ; `tenant_config.fodec_rate_bps` lu dans `ref_parametre_general` (code `FODEC_RATE_BPS`, défaut `100` = 1 %).
- **Timbre Fiscal :** `tenant_config.stamp_duty_millimes` lu dans `ref_parametre_general` (code `STAMP_DUTY_MILLIMES`, défaut `1000` = `1.000 TND`) ; `customer.stamp_duty_exempt = client.stamp_duty_exempt`.
- **Plafond de remise (`remise_max_pct`) :**
  - Calculé comme le minimum des plafonds non nuls entre `article.sous_famille.remise_max_pct` et `client.categorie_client.remise_max_pct`.
  - Si une remise saisie dépasse ce plafond : indicateur `remise_depasse_plafond = true` affiché en temps réel dans l'UI et consigné dans l'audit lors de la soumission/validation.
- **Autres liaisons référentielles :**
  - **Désignation officielle :** `article.designation_fr` / `designation_ar` figée en lecture seule sur la ligne ; le champ optionnel `designation_complementaire` permet d'ajouter des précisions libres (ex. période de prestation, N° de série).
  - **Verrouillage prix en facturation :** `article.prix_verrouille_facture === true` empêche toute surcharge manuelle du `prix_unitaire_ht` sur une facture (`400 Bad Request`, `ERR-FAC-PRICE-LOCKED`).
  - **Éléments liés (`article.elements_lies_ids`) :** la résolution renvoie les fiches synthétiques (avec leurs prix résolus) des articles liés actifs afin que l'UI propose leur ajout en 1 clic (ex. frais de mise en marche, transport).

---

## 4. Modèle de Données Prisma (`apps/commercial-service` — `commercial_db`)

### 4.1 Énumérations Prisma à ajouter

| Enum Prisma | Valeurs |
| :--- | :--- |
| `SalesDocumentType` | `QUOTE`, `ORDER`, `DELIVERY_NOTE`, `INVOICE`, `CREDIT_NOTE` |
| `TariffSource` | `FICHE_CLIENT`, `FICHE_CATEGORIE`, `FICHE_GLOBAL`, `TARIF_ENTITE_CAT`, `TARIF_ENTITE`, `TARIF_CAT`, `TARIF_GLOBAL`, `MANUEL` |
| `LineDiscountType` | `NONE`, `PERCENT`, `FIXED` |
| `QuoteStatus` | `EN_COURS`, `EN_VALIDATION`, `VALIDE`, `REJETE`, `EXPIRE`, `CONVERTI_PARTIELLEMENT`, `CONVERTI` |
| `OrderStatus` | `EN_COURS`, `BLOQUEE_ENCOURS`, `LIVREE_PARTIELLEMENT`, `LIVREE`, `SOLDEE`, `EN_ANNULATION`, `ANNULEE` |
| `DeliveryNoteType` | `BON_LIVRAISON`, `PV_RECEPTION` |
| `DeliveryNoteStatus` | `BROUILLON`, `VALIDE`, `FACTURE_PARTIELLEMENT`, `FACTURE`, `ANNULE` |
| `InvoiceStatus` | `BROUILLON`, `A_VALIDER`, `VALIDEE`, `ANNULEE_AVANT_REGLEMENT`, `ANNULEE_PAR_AVOIR` |
| `PaymentSettlementStatus` | `NON_REGLEE`, `REGLEE_PARTIELLEMENT`, `REGLEE_TOTALEMENT`, `ANNULEE_PAR_AVOIR` |
| `PaymentScheduleStatus` | `NON_REGLEE`, `REGLEE_PARTIELLEMENT`, `REGLEE_TOTALEMENT`, `ANNULEE` |
| `CreditNoteType` | `FULL`, `PARTIAL` |
| `CreditNoteNature` | `QUANTITE`, `FINANCIER` |
| `CreditNoteStatus` | `BROUILLON`, `VALIDE`, `LETTRE` |

### 4.2 `DocumentSequence` (`com_sequence_document`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL` |
| `document_type` | `SalesDocumentType` | `NOT NULL` |
| `exercice` | `INT` | `NOT NULL` (ex. `2026`) |
| `dernier_numero` | `INT` | `NOT NULL`, défaut `0` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

- Contrainte d'unicité : `UNIQUE (tenant_id, document_type, exercice)`.

### 4.3 Devis Clients : `SalesQuote` (`com_devis`) & `SalesQuoteLine` (`com_devis_ligne`)
#### `SalesQuote` (`com_devis`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé en tête de clé |
| `numero_devis` | `VARCHAR(30)` | `NOT NULL` (ex. `DEV-2026-00001`) |
| `version_num` | `INT` | `NOT NULL`, défaut `1` — `UNIQUE (tenant_id, numero_devis, version_num)` |
| `parent_devis_id` | `UUID?` | FK récursive → `com_devis(id)` (chaînage des versions `v1..vN`) |
| `client_id` | `UUID` | `NOT NULL`, FK → `ref_client(id)` (`ON DELETE RESTRICT`) |
| `date_devis` | `DATE` | `NOT NULL` |
| `duree_validite_jours` | `INT` | `NOT NULL`, défaut `30`, `>= 1` |
| `date_expiration` | `DATE` | `NOT NULL`, calculée (`date_devis + duree_validite_jours`) |
| `date_livraison_prevue` | `DATE` | `NOT NULL`, `>= date_devis` |
| `modalite_paiement_id` | `UUID` | `NOT NULL`, FK → `ref_modalite_paiement(id)` (héritée de `ref_client.modalite_paiement_id`) |
| `commercial_user_id` | `UUID` | `NOT NULL` |
| `convertir_fiche_tarif` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `fiche_tarif_generee_id` | `UUID?` | FK → `ref_fiche_tarif(id)` (renseignée à la validation si `convertir_fiche_tarif = true`) |
| `statut` | `QuoteStatus` | `NOT NULL`, défaut `EN_COURS` |
| `alerte_encours` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `depassement_encours_tnd` | `DECIMAL(15,3)?` | Montant de dépassement constaté à la soumission |
| `motif_rejet_id` | `UUID?` | FK → `ref_motif_action(id)` (`categorie_usage = MOTIF_REJET`) |
| `commentaire_rejet` | `TEXT?` | Nullable |
| `validated_by` / `validated_at` | `UUID?` / `TIMESTAMPTZ?` | Nullable |
| `expiration_debloquee` | `BOOLEAN` | `NOT NULL`, défaut `false` — autorise exceptionnellement la conversion d'un devis expiré après déblocage tracé |
| `debloque_expiration_par` / `debloque_expiration_at` / `motif_deblocage_expiration` | `UUID?` / `TIMESTAMPTZ?` / `TEXT?` | Traçabilité obligatoire du déblocage d'expiration (`motif >= 10` caractères, permission `sales.quotes.unlock_expired`) |
| `notes` | `TEXT?` | Conditions particulières / observations |
| Totaux fiscaux (`@repo/fiscal-tn`) | `DECIMAL(15,3)` | `total_brut_ht`, `total_remise`, `total_net_ht`, `total_fodec`, `total_base_tva`, `total_tva`, `total_tva_suspendue`, `total_ttc` |
| `vat_breakdown_json` | `JSONB` | Ventilation TVA par taux (`VatBreakdownItem[]`) |
| `client_snapshot_json` | `JSONB?` | Figé à la validation |
| Audit | Colonnes standard | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` |

#### `SalesQuoteLine` (`com_devis_ligne`)
- `id`, `tenant_id`, `devis_id` (FK `ON DELETE CASCADE`), `ordre` (`INT`), `article_id` (FK `ref_article_service`), `code_article_snapshot` (`VARCHAR(30)`), `designation_snapshot_fr` (`VARCHAR(200)`), `designation_snapshot_ar` (`VARCHAR(200)?`), `designation_complementaire` (`VARCHAR(300)?`), `unite_code_snapshot` (`VARCHAR(40)`), `quantite` (`DECIMAL(12,3)` > `0`), `qte_commandee` (`DECIMAL(12,3)`, `NOT NULL`, défaut `0.000` — cumul des quantités converties vers 1..N commandes), `qte_facturee_directe` (`DECIMAL(12,3)`, `NOT NULL`, défaut `0.000` — cumul des quantités facturées directement depuis le devis sans passer par une commande), `prix_unitaire_ht` (`DECIMAL(15,3)` >= `0`), `tarif_source` (`TariffSource`), `tarif_source_id` (`UUID?`), `discount_type` (`LineDiscountType`, défaut `PERCENT`), `taux_remise_pct` (`DECIMAL(5,2)`, défaut `0.00`), `remise_fixe_tnd` (`DECIMAL(15,3)`, défaut `0.000`), `remise_depasse_plafond` (`BOOLEAN`, défaut `false`), `soumis_fodec` (`BOOLEAN`), `tva_id` (FK `ref_tva`), `tva_code_snapshot` (`VARCHAR(20)`), `taux_tva_theorique` (`DECIMAL(5,2)`), `taux_tva_effectif` (`DECIMAL(5,2)`), `brut_ht`, `montant_remise`, `net_ht`, `montant_fodec`, `base_tva`, `montant_tva`, `montant_ttc` (tous `DECIMAL(15,3)`).
- **Formule invariante du reliquat disponible (anti-double conversion) :**
  $$\text{reliquat\_devis} = \text{quantite} - \text{qte\_commandee} - \text{qte\_facturee\_directe}$$

### 4.4 Commandes Clients : `SalesOrder` (`com_commande`) & `SalesOrderLine` (`com_commande_ligne`)
#### `SalesOrder` (`com_commande`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé |
| `numero_commande` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE (tenant_id, numero_commande)` |
| `reference_bc_client` | `VARCHAR(100)?` | Référence optionnelle du Bon de Commande généré par l'ERP du client ; indexé `(tenant_id, reference_bc_client)` pour la recherche et imprimé sur les PDF BL & Facture |
| `devis_id` | `UUID?` | FK → `com_devis(id)` **sans contrainte d'unicité** (relation `1:N` : un devis peut générer 1 ou plusieurs commandes), indexé `(tenant_id, devis_id)` |
| `client_id` | `UUID` | `NOT NULL`, FK → `ref_client(id)` |
| `date_commande` | `DATE` | `NOT NULL` |
| `date_livraison_prevue` | `DATE` | `NOT NULL`, `>= date_commande` |
| `modalite_paiement_id` | `UUID` | `NOT NULL`, FK → `ref_modalite_paiement(id)` |
| `responsable_suivi_id` | `UUID` | `NOT NULL` |
| `formule_penalite_id` | `UUID?` | FK → `ref_formule_penalite(id)` (héritée par les factures issues de la commande) |
| `statut` | `OrderStatus` | `NOT NULL`, défaut `EN_COURS` |
| `est_bloquee_encours` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `depassement_encours_tnd` | `DECIMAL(15,3)?` | Montant du dépassement constaté |
| `debloquee_par_user_id` / `debloquee_at` / `motif_deblocage` | `UUID?` / `TIMESTAMPTZ?` / `TEXT?` | Traçabilité obligatoire du déblocage manuel |
| `commandes_doublons_json` | `JSONB` | Défaut `[]` — `[{ commande_id, numero_commande, article_id, code_article, qte_restante }]` |
| `motif_solde_annul_id` | `UUID?` | FK → `ref_motif_action(id)` (`categorie_usage = MOTIF_SOLDE_CMD`) |
| `commentaire_solde_annul` | `TEXT?` | Nullable |
| `annulation_demandee_par` / `annulation_validee_par` / `statut_avant_annulation` | `UUID?` / `UUID?` / `OrderStatus?` | Workflow d'annulation à validation hiérarchique (`annulation_validee_par != annulation_demandee_par`) |
| Totaux fiscaux + `vat_breakdown_json` + `client_snapshot_json` + `notes` | Identiques à `com_devis` | — |
| Audit | Colonnes standard | Obligatoires |

#### `SalesOrderLine` (`com_commande_ligne`)
- Mêmes colonnes snapshot, tarif, remise, FODEC, TVA et montants que `com_devis_ligne`, avec :
  - `devis_ligne_id` (`UUID?`, FK optionnelle → `com_devis_ligne(id)`, `ON DELETE RESTRICT`, index `(tenant_id, devis_ligne_id)`)
  - `qte_commandee` (`DECIMAL(12,3)` > `0`)
  - `qte_livree` (`DECIMAL(12,3)`, défaut `0.000`)
  - `qte_facturee` (`DECIMAL(12,3)`, défaut `0.000`)
  - `qte_soldee` (`DECIMAL(12,3)`, défaut `0.000`)

### 4.5 Bons de Livraison & PV de Réception : `DeliveryNote` (`com_bon_livraison`), `DeliveryNoteLine` (`com_bon_livraison_ligne`) & `InvoiceDeliveryNoteLink` (`com_facture_bl`)
#### `DeliveryNote` (`com_bon_livraison`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, exercice_comptable, statut)`, `(tenant_id, client_id)`, `(tenant_id, commande_id)` |
| `numero_bl` | `VARCHAR(40)` | `NOT NULL`, `UNIQUE (tenant_id, numero_bl)` — temporaire `BROUIL-BL-<shortUuid>` en brouillon, numéro séquentiel annuel sans trou `BL-AAAA-NNNNN` à `VALIDE` |
| `has_legal_number` | `BOOLEAN` | `NOT NULL`, défaut `false` (passe à `true` à la validation) |
| `exercice_comptable` | `INT` | `NOT NULL` |
| `type_document` | `DeliveryNoteType` | `NOT NULL`, défaut `BON_LIVRAISON` (`BON_LIVRAISON` \| `PV_RECEPTION`) |
| `commande_id` | `UUID?` | FK optionnelle → `com_commande(id)` (`ON DELETE RESTRICT`, renseigné si BL mono-commande, `NULL` si BL multi-commandes ou BL direct ; la traçabilité fine est portée par `com_bon_livraison_ligne.commande_ligne_id`) |
| `client_id` | `UUID` | `NOT NULL`, FK → `ref_client(id)` (`ON DELETE RESTRICT`) |
| `secteur_zone_id` | `UUID` | `NOT NULL`, FK → `ref_secteur_zone(id)` (`ON DELETE RESTRICT`) |
| `date_livraison` | `DATE` | `NOT NULL` (doit appartenir à un exercice fiscal `OPEN` à la validation) |
| `adresse_livraison` | `TEXT?` | Utilisé en mode `BON_LIVRAISON` (pré-rempli depuis `ref_client.adresse`), optionnel/masqué en mode `PV_RECEPTION` |
| `transporteur` | `VARCHAR(150)?` | Champ logistique (`BON_LIVRAISON`) |
| `immatriculation_vehicule` | `VARCHAR(40)?` | Champ logistique (`BON_LIVRAISON`) |
| `nom_chauffeur` | `VARCHAR(120)?` | Champ logistique (`BON_LIVRAISON`) |
| `observations` | `TEXT?` | Remarques de livraison ou réserves de réception |
| `imprimer_valorise` | `BOOLEAN` | `NOT NULL`, initialisé depuis `ref_parametre_general.BL_IMPRESSION_VALORISEE_DEFAUT` (défaut `false`) |
| `statut` | `DeliveryNoteStatus` | `NOT NULL`, défaut `BROUILLON` (`BROUILLON`, `VALIDE`, `FACTURE_PARTIELLEMENT`, `FACTURE`, `ANNULE`) |
| `validated_by` / `validated_at` | `UUID?` / `TIMESTAMPTZ?` | Horodatage de validation définitive |
| `motif_annulation` | `TEXT?` | Obligatoire (`>= 10` caractères) lors de l'annulation d'un BL validé |
| `cancelled_by` / `cancelled_at` | `UUID?` / `TIMESTAMPTZ?` | Traçabilité d'annulation |
| Totaux fiscaux (`@repo/fiscal-tn`) | `DECIMAL(15,3)` | `montant_brut_ht`, `total_remise`, `montant_ht`, `montant_fodec`, `total_base_tva`, `montant_tva`, `total_tva_suspendue`, `montant_ttc` (sans timbre fiscal : `document_type = "DELIVERY_NOTE"`) |
| `ventilation_tva_json` / `client_snapshot_json` / `tenant_snapshot_json` | `JSONB` | Figés à la validation |
| Audit | Colonnes standard | `created_at`, `created_by`, `updated_at`, `updated_by`, `version_lock` |

#### `DeliveryNoteLine` (`com_bon_livraison_ligne`)
- `id`, `tenant_id`, `bon_livraison_id` (FK `com_bon_livraison`, `ON DELETE CASCADE`), `commande_ligne_id` (`UUID?`, FK `com_commande_ligne`, `ON DELETE RESTRICT`), `ordre` (`INT`), `article_id` (FK `ref_article_service`, `ON DELETE RESTRICT`), snapshots (`code_article_snapshot`, `designation_snapshot_fr`, `designation_snapshot_ar`, `designation_complementaire`, `unite_code_snapshot`), `qte_livree` (`DECIMAL(12,3)` > `0`), `qte_facturee` (`DECIMAL(12,3)`, défaut `0.000`), `prix_unitaire_ht` (`DECIMAL(15,3)` >= `0`), `tarif_source` (`TariffSource`), `tarif_source_id` (`UUID?`), `discount_type` (`LineDiscountType`, défaut `PERCENT`), `taux_remise_pct` (`DECIMAL(5,2)`, défaut `0.00`), `remise_fixe_tnd` (`DECIMAL(15,3)`, défaut `0.000`), `soumis_fodec` (`BOOLEAN`), `tva_id` (FK `ref_tva`), `tva_code_snapshot` (`VARCHAR(20)`), `taux_tva_theorique` (`DECIMAL(5,2)`), `taux_tva_effectif` (`DECIMAL(5,2)`), montants calculés (`brut_ht`, `montant_remise`, `net_ht`, `montant_fodec`, `base_tva`, `montant_tva`, `montant_ttc` en `DECIMAL(15,3)`), `numero_serie_lot` (`VARCHAR(100)?`, optionnel pour la traçabilité matériel/lots).
- Index : `(tenant_id, bon_livraison_id)`, `(tenant_id, commande_ligne_id)`, `(tenant_id, article_id)`.

#### `InvoiceDeliveryNoteLink` (`com_facture_bl`) — Liaison Multi-BL → 1 Facture
- `id` (`UUID` PK), `tenant_id` (`UUID NOT NULL`), `facture_id` (`UUID NOT NULL`, FK `com_facture`, `ON DELETE CASCADE`), `bon_livraison_id` (`UUID NOT NULL`, FK `com_bon_livraison`, `ON DELETE RESTRICT`).
- Contrainte d'unicité : `UNIQUE (tenant_id, facture_id, bon_livraison_id)`.
- Index : `(tenant_id, facture_id)`, `(tenant_id, bon_livraison_id)`.

### 4.6 Factures Clients : `SalesInvoice` (`com_facture`), `SalesInvoiceLine` (`com_facture_ligne`) & `PaymentSchedule` (`com_echeancier_paiement`)
#### `SalesInvoice` (`com_facture`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, exercice, statut)`, `(tenant_id, client_id)` |
| `numero_facture` | `VARCHAR(40)` | `NOT NULL`, `UNIQUE (tenant_id, numero_facture)` — temporaire en brouillon, définitif sans trou à `VALIDEE` |
| `exercice` | `INT` | `NOT NULL` |
| `devis_id` | `UUID?` | FK optionnelle → `com_devis(id)` (`ON DELETE RESTRICT`, renseigné en conversion directe `Devis → Facture`), indexé `(tenant_id, devis_id)` |
| `commande_id` | `UUID?` | FK → `com_commande(id)` (null si facturation directe ou depuis devis) |
| `valant_bl` | `BOOLEAN` | `NOT NULL`, défaut `false` — si `true`, la facture vaut Bon de Livraison à l'impression PDF ; forcé à `false` si rattachée à 1..N BL (`com_facture_bl` non vide) |
| `client_id` | `UUID` | `NOT NULL`, FK → `ref_client(id)` |
| `date_facture` | `DATE` | `NOT NULL` (doit appartenir à un exercice fiscal `OPEN`) |
| `date_echeance_globale` | `DATE` | `NOT NULL` (dernière date d'échéance de l'échéancier) |
| `modalite_paiement_id` | `UUID` | `NOT NULL`, FK → `ref_modalite_paiement(id)` |
| `formule_penalite_id` | `UUID?` | FK → `ref_formule_penalite(id)` |
| `nb_jours_retard_penalite` | `INT` | `NOT NULL`, défaut `0` |
| `penalite_calculee_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` (issue du moteur AST sécurisé) |
| `penalite_appliquee_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` |
| `penalite_surchargee` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `penalite_motif_surcharge` | `TEXT?` | Obligatoire si `penalite_surchargee = true` |
| `statut` | `InvoiceStatus` | `NOT NULL`, défaut `BROUILLON` |
| `statut_reglement` | `PaymentSettlementStatus` | `NOT NULL`, défaut `NON_REGLEE` |
| `timbre_fiscal_applique` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `timbre_fiscal_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` |
| `vat_suspension_applied` | `BOOLEAN` | `NOT NULL`, défaut `false` |
| `vat_suspension_cert_snapshot` / `vat_suspension_po_snapshot` | `VARCHAR(80)?` | Mentions légales figées sur la facture |
| Totaux fiscaux (`@repo/fiscal-tn`) | `DECIMAL(15,3)` | `total_brut_ht`, `total_remise`, `total_net_ht`, `total_fodec`, `total_base_tva`, `total_tva`, `total_tva_suspendue`, `total_ttc`, `net_a_payer_ttc` (`total_ttc + penalite_appliquee_tnd`) |
| `montant_avoirs_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` — cumul des avoirs validés affectés à la facture (strictement séparé des règlements) |
| `montant_regle_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` — cumul des règlements réels encaissés sur la facture (jamais incrémenté par un avoir) |
| `reliquat_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` — **formule invariante :** `reliquat_tnd = net_a_payer_ttc - montant_avoirs_tnd - montant_regle_tnd` *(soit `total_ttc - montant_avoirs_tnd - montant_regle_tnd` hors pénalité)* |
| `montant_lettres_fr` / `montant_lettres_ar` | `TEXT?` | Calculés et figés à la validation |
| `vat_breakdown_json` / `client_snapshot_json` / `tenant_snapshot_json` | `JSONB` | Figés à la validation |
| `motif_rejet_id` / `commentaire_rejet` | `UUID?` / `TEXT?` | En cas de rejet lors de `A_VALIDER` |
| `validated_by` / `validated_at` | `UUID?` / `TIMESTAMPTZ?` | Horodatage légal de figement |
| Audit | Colonnes standard | Obligatoires |

#### `SalesInvoiceLine` (`com_facture_ligne`)
- Mêmes colonnes snapshot/fiscales que `com_devis_ligne` + `devis_ligne_id` (`UUID?`, FK optionnelle → `com_devis_ligne(id)`, `ON DELETE RESTRICT`, index `(tenant_id, devis_ligne_id)`) + `commande_ligne_id` (`UUID?`, FK → `com_commande_ligne(id)`) + `bl_ligne_id` (`UUID?`, FK → `com_bon_livraison_ligne(id)`, index `(tenant_id, bl_ligne_id)`) + `prix_verrouille` (`BOOLEAN`, copié de `ref_article_service.prix_verrouille_facture`).

#### `PaymentSchedule` (`com_echeancier_paiement`)
| Champ | Type SQL / Prisma | Contraintes & Règles |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `tenant_id` | `UUID` | `NOT NULL`, indexé `(tenant_id, facture_id)`, `(tenant_id, date_echeance, statut)` |
| `facture_id` | `UUID` | `NOT NULL`, FK → `com_facture(id)` (`ON DELETE CASCADE`) |
| `numero_tranche` | `INT` | `NOT NULL`, `>= 1` |
| `pourcentage` | `DECIMAL(5,2)` | `NOT NULL` |
| `date_echeance` | `DATE` | `NOT NULL` (calculée selon `RG-MOD-01` : `base_calcul_echeance`, `tranches_json[].jours`, `fin_de_mois`) |
| `montant_tnd` | `DECIMAL(15,3)` | `NOT NULL`, `> 0` — contrainte `SUM(montant_tnd) === facture.net_a_payer_ttc` |
| `montant_regle_tnd` | `DECIMAL(15,3)` | `NOT NULL`, défaut `0.000` |
| `statut` | `PaymentScheduleStatus` | `NOT NULL`, défaut `NON_REGLEE` (`ANNULEE` sur les tranches non réglées en cas d'annulation totale de la facture par avoir) |

### 4.7 Avoirs Clients : `SalesCreditNote` (`com_avoir`), `SalesCreditNoteLine` (`com_avoir_ligne`) & `CreditNoteInvoiceLink` (`com_avoir_facture`)
#### `SalesCreditNote` (`com_avoir`)
- `id`, `tenant_id`, `numero_avoir` (`UNIQUE(tenant_id, numero_avoir)` — temporaire en brouillon, définitif sans trou à `VALIDEE`), `exercice` (`INT`), `client_id` (FK `ref_client`), `date_avoir` (`DATE`), `type_avoir` (`FULL | PARTIAL`), `nature_avoir` (`QUANTITATIF | FINANCIER`), `motif_id` (`UUID`, FK `ref_motif_action`), `motif_texte` (`TEXT`), `refund_stamp_duty` (`BOOLEAN`), **`reouvrir_source_pour_refacturation`** (`BOOLEAN NOT NULL`, défaut `false` — renommage SQL non destructif de `reouvrir_bl_pour_refacturation` via `ALTER TABLE com_avoir RENAME COLUMN reouvrir_bl_pour_refacturation TO reouvrir_source_pour_refacturation` sans aucun `DROP`, conformément à `07-prisma-migrations-safety.md` ; distingue un avoir de correction/regroupement de factures réouvrant les sources amont Devis / BC / BL d'un avoir de retour marchandise ou remise laissant les sources clôturées ; modifiable uniquement au statut brouillon `EN_COURS`), **`sources_reouvertes`** (`BOOLEAN NOT NULL`, défaut `false` — verrou anti-double réouverture), **`sources_reouvertes_at`** (`TIMESTAMPTZ?`), **`sources_reouvertes_par`** (`UUID?`), **`motif_reouverture_sources`** (`VARCHAR?` / `TEXT?` — obligatoire `>= 10` car. en cas de rattrapage a posteriori), `timbre_fiscal_tnd` (`DECIMAL(15,3)`), `accounting_sign` (`INT`, toujours `-1`), `statut` (`EN_COURS | EN_VALIDATION | VALIDEE | ANNULEE` dans `commercial_db` ; `BROUILLON | VALIDE | LETTRE` dans la terminologie métier), totaux fiscaux positifs (`total_brut_ht`, `total_remise`, `total_net_ht`, `total_fodec`, `total_base_tva`, `total_tva`, `total_tva_suspendue`, `total_ttc`), `montant_lettres_fr`, `montant_lettres_ar`, `vat_breakdown_json`, `client_snapshot_json`, `tenant_snapshot_json`, `validated_by`, `validated_at`, colonnes d'audit.

#### `SalesCreditNoteLine` (`com_avoir_ligne`)
- Colonnes snapshot/fiscales identiques à `com_facture_ligne` + `facture_id` (`UUID?`, FK → `com_facture(id)`, `ON DELETE RESTRICT`, index `(tenant_id, facture_id)`) + **`facture_ligne_id`** (`UUID?`, FK → `com_facture_ligne(id)`, `ON DELETE RESTRICT`, index `(tenant_id, facture_ligne_id)` — obligatoire pour la traçabilité exacte ligne à ligne vers `com_facture_ligne.bl_ligne_id`, `com_facture_ligne.commande_ligne_id` **et** `com_facture_ligne.devis_ligne_id`, indispensable aussi bien sur les avoirs `FULL` que `PARTIAL` lorsque `reouvrir_source_pour_refacturation = true` ou lors d'un rattrapage a posteriori).

#### `CreditNoteInvoiceLink` (`com_avoir_facture`)
- `id`, `tenant_id`, `avoir_id` (FK `com_avoir`, `ON DELETE CASCADE`), `facture_id` (FK `com_facture`, `ON DELETE RESTRICT`), `montant_affecte_tnd` (`DECIMAL(15,3)` > `0`).
- Unicité : `UNIQUE (tenant_id, avoir_id, facture_id)`.

---

## 5. Cycle de Vie & Règles Métier des 5 Documents

### 5.1 Devis Clients (`PROC-02` — `com_devis`)
- **Création & Modification (`RG-DEV-01`) :** modification directe autorisée uniquement au statut `EN_COURS`. Au moins 1 ligne, `quantite > 0`, `duree_validite_jours >= 1`, `date_livraison_prevue >= date_devis`. Calcul automatique `date_expiration = date_devis + duree_validite_jours`.
- **Contrôle d'encours (informatif / non bloquant) :** si `client.encours_consomme_tnd + devis.total_ttc > client.encours_autorise_tnd`, `alerte_encours = true` et `depassement_encours_tnd` est calculé et tracé, **sans bloquer** la création ni la soumission.
- **Soumission & Validation / Rejet :**
  - `POST /api/sales/quotes/{id}/submit` → `EN_VALIDATION`.
  - `POST /api/sales/quotes/{id}/validate` (requiert `quote:validate`) → `VALIDE`, fige `client_snapshot_json`, et si `convertir_fiche_tarif === true`, crée automatiquement une `ref_fiche_tarif` (`portee = CLIENT`, `client_id = devis.client_id`, `devis_origine_id = devis.id`, `date_debut = date_devis`, `date_fin = date_expiration`, `statut = ACTIVE`, reprenant les lignes du devis) de manière idempotente.
  - `POST /api/sales/quotes/{id}/reject` (requiert `quote:validate`) → `REJETE`, exige `motif_rejet_id` (`categorie_usage = MOTIF_REJET`) et/ou `commentaire_rejet`.
- **Versioning (`v1..vN`) :** `POST /api/sales/quotes/{id}/revise` sur un devis `VALIDE`, `REJETE` ou `EXPIRE` clone l'en-tête et les lignes en `EN_COURS` avec le même `numero_devis`, `version_num = max(version_num) + 1`, `parent_devis_id = devis.id`.
- **Expiration automatique & Déblocage tracé :**
  - Tout devis `VALIDE` dont `date_expiration < today` passe à `EXPIRE` (vérifié à la lecture/conversion et par tâche périodique quotidienne à 00:01 `Africa/Tunis`).
  - Lors de toute tentative de conversion en commande ou en facture directe, si `date_expiration < date_document` (ou statut `EXPIRE`) et `expiration_debloquee === false`, la conversion est **bloquée automatiquement** (`409 Conflict`, `ERR-CMD-002`).
  - Un utilisateur disposant de la permission RBAC dédiée **`sales.quotes.unlock_expired`** peut débloquer le devis via **`POST /api/sales/quotes/{id}/unlock-expired`** en fournissant un `motif_deblocage_expiration` obligatoire d'au moins **10 caractères** (`400 Bad Request` sinon). L'action trace `debloque_expiration_par = user_id`, `debloque_expiration_at = now()`, `motif_deblocage_expiration`, positionne `expiration_debloquee = true`, et publie `commercial.quote.expiration_unlocked` sur Kafka. Un devis ainsi débloqué peut ensuite être converti en 1..N commandes ou factures directes.
- **Conversion Multi-Commandes (`1:N`) vers Commandes (`POST /api/sales/quotes/{id}/convert-to-order`) :**
  - Autorisée si `statut IN ('VALIDE', 'CONVERTI_PARTIELLEMENT')` (ou `EXPIRE` avec `expiration_debloquee === true`) et `date_expiration >= date_commande` (sauf `expiration_debloquee === true`). Si le devis est déjà totalement `CONVERTI`, rejette `409 Conflict` (`ERR-DEV-ALREADY-CONVERTED`).
  - Accepte en entrée optionnelle `reference_bc_client` (`VARCHAR(100)?`) et une sélection `lignes?: [{ devis_ligne_id, quantite }]` (si `lignes` est omis, convertit 100 % du `reliquat_devis` disponible de toutes les lignes du devis).
  - Exécutée dans une transaction ACID avec verrou `SELECT ... FOR UPDATE` sur le devis et ses lignes :
    1. Contrôle strict par ligne sur l'invariant anti-double conversion : `quantite > 0` et `quantite <= reliquat_devis` (où `reliquat_devis = devis_ligne.quantite - devis_ligne.qte_commandee - devis_ligne.qte_facturee_directe`) ; tout dépassement est rejeté avec `400 Bad Request` (`ERR-CMD-EXCEEDS-QUOTE`).
    2. Crée la `com_commande` (`devis_id = devis.id`, `reference_bc_client`, héritage des prix/remises/TVA/modalités) et ses `com_commande_ligne` liées par `devis_ligne_id`.
    3. Incrémente atomiquement `com_devis_ligne.qte_commandee += quantite`.
    4. Met à jour `com_devis.statut` : passe à **`CONVERTI`** si toutes les lignes atteignent `reliquat_devis === 0` (`qte_commandee + qte_facturee_directe === quantite`) ; sinon passe/reste à **`CONVERTI_PARTIELLEMENT`**.
    5. Publie `commercial.quote.converted` (`target_type = ORDER`) et `commercial.order.created`.
- **Conversion directe `Devis → Facture` (anti-double conversion) :** détaillée en section 5.4 (Mode C — `POST /api/sales/invoices/from-quote/{quoteId}`). Partage la même formule invariante `reliquat_devis = quantite - qte_commandee - qte_facturee_directe`, empêchant toute double conversion entre Commandes et Factures directes. Si une facture brouillon (`EN_COURS`) issue d'un devis est annulée ou supprimée avant validation, `qte_facturee_directe` est libérée atomiquement et `com_devis.statut` est réajusté (`CONVERTI` → `CONVERTI_PARTIELLEMENT`, ou `VALIDE` si toutes les lignes reviennent à `qte_commandee === 0` et `qte_facturee_directe === 0`).

### 5.2 Commandes Clients (`PROC-03` — `com_commande`)
- **Blocage statut client (`ERR-CMD-001`) :** si `client.statut IN (BLOQUE_RECOUVREMENT, CONTENTIEUX, INACTIF)`, la création directe ou par conversion devis est immédiatement refusée (`403 Forbidden`, `ERR-CMD-001`).
- **Contrôle atomique Encours & Doublons à la création :**
  - Exécuté dans une transaction ACID avec verrou `SELECT ... FOR UPDATE` sur la ligne `ref_client` :
    1. **Dépassement d'encours :** si `client.encours_consomme_tnd + cmd.total_ttc > client.encours_autorise_tnd`, la commande est créée au statut **`BLOQUEE_ENCOURS`** (`est_bloquee_encours = true`, `depassement_encours_tnd > 0`) et publie `commercial.order.credit_blocked`.
    2. **Détection doublon d'article (non bloquant) :** recherche sur `com_commande_ligne` du même `(tenant_id, client_id)` où `commande.statut IN (EN_COURS, LIVREE_PARTIELLEMENT)` et `qte_livree < qte_commandee` pour tout `article_id` présent dans la nouvelle commande. Les doublons trouvés sont stockés dans `commandes_doublons_json` et affichés en bandeau d'alerte non bloquant.
- **Déblocage manuel tracé :** `POST /api/sales/orders/{id}/unblock-credit` (requiert `order:unblock_credit`) exige un `motif_deblocage` non vide, enregistre `debloquee_par_user_id = user_id`, `debloquee_at = now()`, bascule le statut vers `EN_COURS`, recalcule `ref_client.encours_consomme_tnd` et publie `commercial.order.credit_unblocked`.
- **N° Bon de Commande Client (`reference_bc_client`) :** champ optionnel (`VARCHAR(100)`) saisissable à la création directe (`POST /api/sales/orders`), à la conversion depuis devis (`POST /api/sales/quotes/{id}/convert-to-order`) et en édition (`PATCH /api/sales/orders/{id}`), indexé et recherchable via `GET /api/sales/orders?search=...`, et automatiquement propagé sur les PDF des BL et des Factures couvrant cette commande.
- **Formule de pénalité de retard :** `formule_penalite_id` optionnelle (FK `ref_formule_penalite` active du tenant), héritée automatiquement lors de la facturation.
- **Suivi des quantités, Solde & Annulation hiérarchique :**
  - Solde/apurement manuel (`POST /api/sales/orders/{id}/close`, requiert `order:close_cancel`) : exige `motif_solde_annul_id` (`categorie_usage = MOTIF_SOLDE_CMD`), clôture les reliquats (`qte_soldee = qte_commandee - qte_facturee`), passe la commande à `SOLDEE` et libère l'encours correspondant.
  - Annulation en 2 temps (`POST /api/sales/orders/{id}/request-cancel` → `EN_ANNULATION`, puis `POST /api/sales/orders/{id}/decide-cancel` avec `decision = VALIDER | REFUSER`) : exige **`annulation_validee_par !== annulation_demandee_par`** (`403 Forbidden`, `ERR-CMD-SELF-APPROVE-FORBIDDEN`). Si validée → `ANNULEE` et libération d'encours ; si refusée → retour à `statut_avant_annulation`.
- **Recalcul temps réel de `ref_client.encours_consomme_tnd` (zéro double comptage Commande / BL / Facture) :**
  $$\text{encours\_consomme\_tnd} = \sum_{\substack{\text{cmd} \in \{\text{EN\_COURS}, \text{LIVREE\_PARTIELLEMENT}, \text{LIVREE}\}}} \text{reliquat\_non\_facture\_ttc}(\text{cmd}) + \sum_{\substack{\text{lignes BL directes } (\text{commande\_ligne\_id IS NULL}) \\ \text{sur BL } \in \{\text{VALIDE}, \text{FACTURE\_PARTIELLEMENT}\}}} \text{reliquat\_non\_facture\_ttc}(\text{bl\_ligne}) + \sum_{\text{fac} \in \{\text{VALIDEE}\}} \text{fac.reliquat\_tnd}$$
  *(Toute ligne de BL rattachée à une commande via `commande_ligne_id` — y compris dans un BL multi-commandes où `bl.commande_id IS NULL` — est déjà couverte par le reliquat non facturé de sa commande ; seules les lignes de BL directes sans `commande_ligne_id` consomment l'encours dès validation du BL jusqu'à leur facturation ; dès validation de la facture, l'encours bascule sans double comptage sur la facture. Lors de la réouverture des sources via un avoir — soit à la validation avec `reouvrir_source_pour_refacturation = true`, soit lors d'un rattrapage a posteriori `POST /api/sales/credit-notes/{id}/reopen-sources` — la baisse de `SUM(fac.reliquat_tnd)` et la restauration symétrique de `reliquat_non_facture_ttc` sur les commandes/BL réouverts s'effectuent dans une transaction ACID avant le recalcul final de `encours_consomme_tnd` : l'encours reflète exactement l'engagement livré/commandé en attente de refacturation, puis bascule sur la nouvelle facture sans aucun double comptage ni dérive — le timbre fiscal n'étant comptabilisé qu'une seule fois sur la nouvelle facture. À l'inverse, si les sources ne sont pas réouvertes, les `qte_facturee` restent inchangées et l'encours client diminue définitivement du montant crédité.)*
  Recalculé atomiquement sous verrou `SELECT FOR UPDATE` sur `ref_client` à chaque changement d'état impactant une commande, un BL direct, une facture ou un avoir.

### 5.3 Bons de Livraison & PV de Réception (`com_bon_livraison`) — Support Multi-Commandes (`N:M`)
- **Règle d'appartenance & traçabilité ligne à ligne :**
  - Un `com_bon_livraison` appartient toujours à un **seul `client_id`** du tenant.
  - `com_bon_livraison.commande_id` est renseigné si toutes les lignes commandées du BL proviennent d'une **seule** commande ; il reste **`NULL`** pour un **BL multi-commandes** ou un **BL direct** sans commande.
  - La traçabilité fine vers les commandes est systématiquement portée par **`com_bon_livraison_ligne.commande_ligne_id`**.
- **Création depuis une Commande (`POST /api/sales/delivery-notes/from-order/{orderId}`, requiert `delivery_note:create`) :**
  - Autorisée uniquement si `commande.statut IN ('EN_COURS', 'LIVREE_PARTIELLEMENT')` (rejet `409 Conflict`, `ERR-CMD-CREDIT-BLOCKED` si `BLOQUEE_ENCOURS`, ou `ERR-SALES-INVALID-TRANSITION` pour tout autre statut).
  - Pour chaque ligne livrée, contrôle strict `qte_livree > 0` et `qte_livree <= (commande_ligne.qte_commandee - commande_ligne.qte_livree - commande_ligne.qte_soldee)` (`400 Bad Request`, `ERR-BL-EXCEEDS-ORDER`).
  - Hérite client, `secteur_zone_id`, prix unitaires HT, remises, FODEC et TVA de la commande ; permet de choisir `type_document` (`BON_LIVRAISON` ou `PV_RECEPTION`) et de renseigner `numero_serie_lot` par ligne.
- **Création Multi-Commandes ou Directe (`POST /api/sales/delivery-notes`, requiert `delivery_note:create`) :**
  - Un même BL peut regrouper des portions de lignes issues de **plusieurs commandes ouvertes (`EN_COURS` / `LIVREE_PARTIELLEMENT`) du même client** en fournissant `commande_ligne_id` sur chaque ligne concernée (avec récupération simplifiée des lignes livrables via `GET /api/sales/orders/deliverable-lines?client_id=...`).
  - Contrôles stricts : toutes les `commande_ligne_id` référencées doivent appartenir au même `tenant_id` (`404` sinon) et au même `client_id` que le BL (`400 Bad Request`, `ERR-BL-MIXED-CLIENTS`), provenir de commandes au statut `EN_COURS` ou `LIVREE_PARTIELLEMENT` (`409 Conflict`, `ERR-CMD-CREDIT-BLOCKED` si `BLOQUEE_ENCOURS`), et respecter `qte_livree <= reliquat_livrable` (`400 Bad Request`, `ERR-BL-EXCEEDS-ORDER`).
  - Pour un BL direct (lignes sans `commande_ligne_id`), refuse si `client.statut IN ('BLOQUE_RECOUVREMENT', 'CONTENTIEUX', 'INACTIF')` (`403 Forbidden`, `ERR-BL-CLIENT-BLOCKED`) et valorise les lignes via `sales-pricing`.
- **Édition brouillon (`PATCH /api/sales/delivery-notes/{id}`, requiert `delivery_note:create`) :** autorisée uniquement au statut `BROUILLON` (y compris ajout/retrait de lignes issues d'une ou plusieurs commandes du même client), avec contrôle `version_lock` (`409 Conflict`, `ERR-CONCURRENCY-CONFLICT`).
- **Validation définitive (`POST /api/sales/delivery-notes/{id}/validate`, requiert `delivery_note:validate`) :**
  Exécutée dans une transaction ACID :
  1. Vérifie que `statut === 'BROUILLON'` et que `date_livraison` appartient à un exercice fiscal `OPEN` (`400`, `ERR-SALES-FISCAL-YEAR-CLOSED`).
  2. Recalcule tous les totaux via `@repo/fiscal-tn` (`document_type = "DELIVERY_NOTE"`, zéro timbre fiscal).
  3. Attribue le numéro séquentiel annuel sans trou (`BL-AAAA-NNNNN`, `has_legal_number = true`) depuis `com_sequence_document` sous `SELECT ... FOR UPDATE`.
  4. Fige `client_snapshot_json`, `tenant_snapshot_json`, `ventilation_tva_json`, `validated_by`, `validated_at`, et passe `statut` à **`VALIDE`**.
  5. **Pour chaque ligne rattachée à une commande (`commande_ligne_id !== null`) :** verrouille les lignes/commandes concernées, re-vérifie `qte_livree <= reliquat_livrable` (`ERR-BL-EXCEEDS-ORDER`), incrémente atomiquement `com_commande_ligne.qte_livree`, et recalcule le statut de **chaque commande distincte impactée** :
     - **`LIVREE`** lorsque toutes les lignes de la commande vérifient `qte_livree + qte_soldee >= qte_commandee`.
     - **`LIVREE_PARTIELLEMENT`** sinon.
  6. **Si le BL contient au moins une ligne directe (`commande_ligne_id === null`) :** recalcule atomiquement `ref_client.encours_consomme_tnd` sous verrou `SELECT ... FOR UPDATE` sur `ref_client`.
  7. Publie `commercial.delivery_note.validated` sur Kafka (incluant `source_order_ids`).
- **Annulation contrôlée (`POST /api/sales/delivery-notes/{id}/cancel`, requiert `delivery_note:cancel`) :**
  - Autorisée uniquement si `statut === 'VALIDE'`, `SUM(com_bon_livraison_ligne.qte_facturee) === 0`, et **aucune facture rattachée via `com_facture_bl` (même en brouillon / `EN_COURS` / `EN_VALIDATION`)** ; sinon rejet `409 Conflict` (`ERR-BL-ALREADY-INVOICED`).
  - Exige un `motif_annulation` obligatoire d'au moins **10 caractères** (`400 Bad Request` sinon).
  - Passe `statut` à **`ANNULE`**, enregistre `cancelled_by` / `cancelled_at` / `motif_annulation`, restaure atomiquement `com_commande_ligne.qte_livree` sur toutes les lignes liées, recalcule le statut de **chaque commande impactée** (`LIVREE` → `LIVREE_PARTIELLEMENT` ou `EN_COURS`), libère l'encours client pour les éventuelles lignes directes, et publie `commercial.delivery_note.cancelled`.
- **PDF Légal BL / PV (`GET /api/sales/delivery-notes/{id}/pdf?lang=fr|ar&valued=true|false`) :**
  - Si `valued` est omis, utilise `bl.imprimer_valorise` (initialisé depuis `BL_IMPRESSION_VALORISEE_DEFAUT`, défaut `false`).
  - **Mode Non valorisé (`valued=false`) :** affiche uniquement code, désignation (+ complément), N° série/lot, unité et quantité livrée — **sans aucun prix unitaire, remise, TVA ni total**.
  - **Mode Valorisé (`valued=true`) :** affiche le tableau complet valorisé + ventilation TVA + FODEC + Total TTC (sans timbre fiscal).
  - **Mentions légales TN :** MF & RNE société/client, N° séquentiel sans trou, date de livraison, N° commande(s) origine, **et impression visible du ou des `N° BC Client` (`reference_bc_client` uniques non nuls des commandes couvertes par le BL)** ; en mode `BON_LIVRAISON` → titre *« Bon de Livraison » / « وصل تسليم »*, adresse de livraison, transporteur, immatriculation véhicule, nom chauffeur, N° série/lot ; en mode `PV_RECEPTION` → titre *« Procès-Verbal de Réception » / « محضر استلام »*, masquage des champs logistiques/transport ; **double cadre signature & cachet** *Expéditeur / Prestataire* et *Réceptionnaire / Client* (date, nom, signature/cachet).

### 5.4 Factures Clients (`PROC-04` — `com_facture`) — Multi-Sources (BL, Commande, Devis ou Direct) & Option `valant_bl`
- **Modes de création (zéro double facturation / zéro double conversion) :**
  1. **Mode A — Facturer par BL (`POST /api/sales/invoices/from-delivery-notes`, requiert `invoice:create`) :**
     - Reçoit un tableau `deliveryNoteIds[]` (1..N UUIDs) appartenant au **même `tenant_id`** (`404` sinon) et au **même `client_id`** (`400 Bad Request`, `ERR-FAC-BL-MIXED-CLIENTS`), tous au statut **`VALIDE`** ou **`FACTURE_PARTIELLEMENT`** (`400 Bad Request`, `ERR-FAC-BL-NOT-VALIDATED`).
     - Reprend automatiquement les quantités livrées non encore facturées (`bl_ligne.qte_livree - bl_ligne.qte_facturee > 0`, avec facturation partielle possible `<= reliquat`), en conservant `bl_ligne_id` et `commande_ligne_id`, et crée les liaisons dans `com_facture_bl`.
     - **Modalité de paiement par défaut :** si non explicitement fournie dans la requête (notamment lorsque les BL couvrent plusieurs commandes), la facture hérite par défaut de **`ref_client.modalite_paiement_id`** (modifiable librement sur le brouillon de facture avant validation).
     - `com_facture.commande_id` est renseigné uniquement si tous les BL sélectionnés appartiennent à une seule et même commande, sinon `NULL` (traçabilité exacte portée par `com_facture_ligne.commande_ligne_id` et `bl_ligne_id`).
     - `valant_bl` est **forcé à `false`** (cf. règle `valant_bl` ci-dessous).
  2. **Mode B — Facturer par Commande (`POST /api/sales/invoices/from-order/{orderId}`, requiert `invoice:create` ; alias historique `/api/sales/orders/{id}/create-invoice`) :**
     - Supporte le paramètre optionnel `mode` (`'DELIVERED_ONLY' | 'ORDER_REMAINING'`) avec détection automatique par défaut :
       - **Cas Matériel (`mode = 'DELIVERED_ONLY'`, sélectionné automatiquement par défaut si la commande possède des lignes de BL validées non encore facturées) :**
         - Rassemble **uniquement les quantités déjà livrées via BL validés** (`bl_ligne.qte_livree - bl_ligne.qte_facturee > 0`) appartenant à **cette commande** (`com_commande_ligne.commande_id = orderId`) — même si un BL concerné est un BL multi-commandes regroupant d'autres commandes, seules les lignes de *cette* commande sont reprises.
         - Crée automatiquement les liens `com_facture_bl`, renseigne `bl_ligne_id` + `commande_ligne_id` sur chaque ligne de facture, rattache `com_facture.commande_id = orderId`, hérite la modalité/pénalité de la commande, porte le **`reference_bc_client`** exact de la commande, et force `valant_bl = false`.
       - **Cas Services ou reliquat hors BL (`mode = 'ORDER_REMAINING'`, sélectionné automatiquement par défaut si la commande n'a aucun BL validé non facturé, ou sur choix explicite de l'utilisateur) :**
         - Facture directement le reliquat non livré et non facturé de la commande, strictement plafonné par ligne contre toute double facturation :
           $$\text{qte\_facturable\_directe} = \text{qte\_commandee} - \text{qte\_soldee} - \text{qte\_facturee} - \text{qte\_livree\_non\_facturee}$$
           *(où `qte_livree_non_facturee = SUM(bl_ligne.qte_livree - bl_ligne.qte_facturee)` sur les BL validés / partiellement facturés rattachés à cette ligne).* Toute tentative dépassant ce plafond est rejetée (`409 Conflict`, `ERR-CMD-OVER-INVOICING-WITH-BL`).
         - Si le paramètre tenant `BL_OBLIGATOIRE_POUR_BIENS = true` et qu'au moins une ligne en mode `ORDER_REMAINING` porte sur un article de type **bien matériel**, la facturation directe sans BL est rejetée (`400 Bad Request`, `ERR-FAC-BL-REQUIRED-FOR-GOODS`).
  3. **Mode C — Facturer directement depuis un Devis (`POST /api/sales/invoices/from-quote/{quoteId}`, requiert `invoice:create`) :**
     - Accepte en entrée `{ dateFacture?: string, modalitePaiementId?: string, valantBl?: boolean, lines?: Array<{ devisLigneId: string, quantite: number }> }` (si `lines` est omis, facture 100 % du `reliquat_devis` disponible sur toutes les lignes du devis).
     - Exécuté dans une transaction ACID avec verrou `SELECT ... FOR UPDATE` sur le devis et ses lignes :
       1. Vérifie que le devis appartient au même `tenant_id` (`404` sinon), que `statut IN ('VALIDE', 'CONVERTI_PARTIELLEMENT')` (ou `EXPIRE` avec `expiration_debloquee === true` ; si déjà `CONVERTI`, rejette `409 Conflict`, `ERR-DEV-ALREADY-CONVERTED`), et qu'il n'est pas expiré (`date_expiration >= dateFacture` ou `expiration_debloquee === true`, sinon `409 Conflict`, `ERR-CMD-002`).
       2. Vérifie que le client n'est pas bloqué (`BLOQUE_RECOUVREMENT` / `CONTENTIEUX` / `INACTIF` → `403 Forbidden`, `ERR-CMD-001`) et applique le contrôle `BL_OBLIGATOIRE_POUR_BIENS` si activé pour les biens matériels (`400`, `ERR-FAC-BL-REQUIRED-FOR-GOODS`).
       3. Contrôle strict par ligne sur la formule invariante anti-double conversion : `quantite > 0` et `quantite <= reliquat_devis` (`reliquat_devis = quantite_devis - qte_commandee - qte_facturee_directe`) ; tout dépassement est rejeté avec `400 Bad Request` (`ERR-FAC-EXCEEDS-QUOTE`).
       4. Crée le brouillon `com_facture` (`devis_id = devis.id`, `commande_id = null`, héritage des prix/remises/TVA/modalités du devis, `valant_bl` selon la règle ci-dessous) et ses `com_facture_ligne` liées par `devis_ligne_id`.
       5. Incrémente atomiquement `com_devis_ligne.qte_facturee_directe += quantite` et met à jour `com_devis.statut` : **`CONVERTI`** si toutes les lignes ont `reliquat_devis === 0`, sinon **`CONVERTI_PARTIELLEMENT`**.
       6. Publie `commercial.quote.converted` (`target_type = INVOICE`) et `commercial.invoice.created` (`billing_mode = FROM_QUOTE`).
     - **Libération sur annulation / suppression d'un brouillon (`EN_COURS`) :** si une facture brouillon issue d'un devis (`devis_id !== null`, `statut === EN_COURS`) est annulée ou supprimée (`DELETE /api/sales/invoices/{id}`) avant validation définitive, la transaction verrouille le devis et ses lignes, décrémente `com_devis_ligne.qte_facturee_directe -= facture_ligne.quantite`, et réajuste `com_devis.statut` (`CONVERTI` → `CONVERTI_PARTIELLEMENT`, ou `VALIDE` si toutes les lignes ont `qte_commandee === 0` et `qte_facturee_directe === 0`).
  4. **Facturation directe (`POST /api/sales/invoices`) :** saisie libre avec résolution tarifaire automatique (soumise au contrôle `BL_OBLIGATOIRE_POUR_BIENS` uniquement pour les articles biens matériels si le paramètre est activé ; 100 % libre pour les services et par défaut).
  5. **Duplication en 1 clic (`POST /api/sales/invoices/{id}/duplicate`, requiert `invoice:create`) — Déblocage des Factures vierges (sans Devis, ni BC, ni BL) :**
     - Accessible sur toute facture existante du même `tenant_id` (`404` sinon), notamment les factures au statut `ANNULEE_PAR_AVOIR`, `VALIDEE` ou `ANNULEE`.
     - Crée immédiatement une nouvelle facture en brouillon (`EN_COURS`) portant un identifiant temporaire non séquentiel (`BROUIL-FAC-<shortUuid>`) et la **date du jour** (`date_facture = today`).
     - Recopie depuis la facture source : `client_id` (et `secteur_zone_id`), devise (`TND`), `modalite_paiement_id`, `formule_penalite_id`, `valant_bl`, `notes` (observations) et l'intégralité des lignes (articles, désignations officielles et complémentaires, quantités, prix unitaires HT, remises, TVA, FODEC).
     - **Purge stricte des liens sources :** ne recopie **aucun** lien amont (`devis_id = null`, `commande_id = null`, `com_facture_bl` vide, et sur chaque ligne `bl_ligne_id = null`, `commande_ligne_id = null`, `devis_ligne_id = null`), évitant tout conflit ou double facturation avec d'éventuels documents sources.
     - Recalcule tous les totaux fiscaux à la date du jour via `@repo/fiscal-tn` (incluant la réévaluation de la validité d'une éventuelle suspension TVA du client à `date_facture`) et publie `commercial.invoice.created` (`billing_mode = DIRECT`, `duplicated_from_invoice_id = source.id`).
     - Le contrôle de statut client (`BLOQUE_RECOUVREMENT`, `CONTENTIEUX`, `INACTIF`) et le contrôle d'encours s'appliquent normalement lors de la validation de la nouvelle facture.
- **Option `Facture valant Bon de Livraison` (`valant_bl`) — Règle métier & pré-remplissage intelligent :**
  - **Facture rattachée à 1..N BL (`com_facture_bl` non vide, i.e. `from-delivery-notes` ou `from-order` en mode `DELIVERED_ONLY`) :** `valant_bl` est **forcé à `false`** et non modifiable. Toute tentative d'activer `valant_bl = true` (à la création ou via `PATCH /api/sales/invoices/{id}`) est rejetée avec **`400 Bad Request` (`ERR-FAC-VALANT-BL-CONFLICT`)**.
  - **Facture vierge, depuis un Devis (`from-quote`), ou depuis une Commande sans BL (`mode = ORDER_REMAINING`) :** lorsque `valant_bl` n'est pas explicitement imposé dans la requête, il est **pré-coché automatiquement à `true`** si au moins une ligne porte sur un article de nature/type matériel (non-service : `BIEN` / `MARCHANDISE` / `PRODUIT_FINI` / `MATERIEL`), et à `false` si toutes les lignes sont des prestations de services. Il reste **librement modifiable** par l'utilisateur tant que la facture est en brouillon (`EN_COURS` / `BROUILLON`), puis figé de manière immuable à la validation (`VALIDEE`).
- **Verrouillage des prix (`prix_verrouille_facture`) :** toute ligne dont l'article a `prix_verrouille_facture === true` interdit la modification manuelle de `prix_unitaire_ht` (`400 Bad Request`, `ERR-FAC-PRICE-LOCKED`).
- **Pénalité de retard (`ref_formule_penalite` + moteur AST sécurisé) :**
  - Si `formule_penalite_id` est présente et `nb_jours_retard_penalite > 0`, le backend évalue l'expression AST sécurisée (sans `eval`) avec `MONTANT_HT = total_net_ht`, `MONTANT_TTC = total_ttc`, `NB_JOURS_RETARD = nb_jours_retard_penalite`, `TAUX_FIXE`, `PLAFOND_PCT`, `jours_franchise`, produisant `penalite_calculee_tnd`.
  - Si `formule.modifiable_facture === true`, l'utilisateur peut surcharger `penalite_appliquee_tnd` en fournissant un `penalite_motif_surcharge` obligatoire (`penalite_surchargee = true`, tracé dans Kafka/audit). Si `modifiable_facture === false`, toute surcharge est rejetée (`403 Forbidden`, `ERR-FAC-PENALTY-LOCKED`).
- **Validation définitive (`POST /api/sales/invoices/{id}/validate`, requiert `invoice:validate`) :**
  Exécutée dans une seule transaction ACID :
  1. Vérifie que `date_facture` appartient à un exercice fiscal `OPEN`.
  2. Recalcule tous les totaux via `@repo/fiscal-tn` (garantie zéro écart).
  3. Attribue le numéro légal continu sans trou depuis `com_sequence_document` (`SELECT ... FOR UPDATE`).
  4. Fige `client_snapshot_json`, `tenant_snapshot_json`, `vat_breakdown_json`, `montant_lettres_fr`, `montant_lettres_ar`, `montant_avoirs_tnd = 0.000`, `montant_regle_tnd = 0.000`, `reliquat_tnd = net_a_payer_ttc`.
  5. Génère les tranches de `com_echeancier_paiement` depuis `ref_modalite_paiement` (`RG-MOD-01`, avec ajustement de l'éventuel millime résiduel sur la dernière tranche afin que `SUM(montant_tnd) === net_a_payer_ttc`).
  6. **Si issue de 1..N BL (`com_facture_bl`) ou de lignes de commande (`commande_ligne_id`) :** re-vérifie sous verrou que `quantite <= bl_ligne.qte_livree - bl_ligne.qte_facturee` (pour les lignes BL) et `quantite <= reliquat_facturable` (pour les lignes commande directes), incrémente atomiquement **`com_bon_livraison_ligne.qte_facturee` ET `com_commande_ligne.qte_facturee`** (pour chaque ligne liée), fait basculer chaque BL lié à **`FACTURE_PARTIELLEMENT`** ou **`FACTURE`** (lorsque toutes ses lignes ont `qte_facturee >= qte_livree`), et publie `commercial.delivery_note.invoiced` pour chaque BL impacté. *(Symétriquement, `cancel-validation` décrémente `com_bon_livraison_ligne.qte_facturee` et `com_commande_ligne.qte_facturee`, puis recalcule le statut de chaque BL lié).*
  7. Recalcule `ref_client.encours_consomme_tnd` sans double comptage.
  8. Passe le statut à `VALIDEE` et publie `commercial.invoice.validated`.
- **Immuabilité légale stricte :**
  - Une facture `VALIDEE` ou `ANNULEE_PAR_AVOIR` rejette tout `PATCH` / `DELETE` (`409 Conflict`, `ERR-FAC-IMMUTABLE`).
  - L'annulation de validation (`POST /api/sales/invoices/{id}/cancel-validation`, requiert `invoice:cancel_validation`) n'est autorisée **que si** `statut === VALIDEE` ET `montant_regle_tnd === 0.000` ET `montant_avoirs_tnd === 0.000` (aucun règlement, aucun avoir lié) ; sinon rejet `409 Conflict` (`ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE`) imposant l'émission d'une **Facture d'Avoir**.
- **PDF Légal Tunisien (`GET /api/sales/invoices/{id}/pdf`) :**
  - **En-tête conditionnel selon `valant_bl` :**
    - Si `valant_bl === false` : titre standard **« FACTURE »** (FR) / **« فاتورة »** (AR).
    - Si `valant_bl === true` : titre **« FACTURE / BON DE LIVRAISON »** (FR) / **« فاتورة / وصل تسليم »** (AR) + ajout en bas de page du **double cadre signature & cachet de réception client** (avec champ **date de réception**).
  - Mentions obligatoires : Raison sociale, adresse, MF, RNE, RIB et logo de la société (`tenant_snapshot_json`) ; Raison sociale, adresse, MF et RNE du client (`client_snapshot_json`) ; N° légal sans trou, date facture, N° devis ou commande(s) origine, **impression visible de tous les `N° BC Client` (`reference_bc_client` uniques non nuls des commandes couvertes)**, **et automatiquement la liste des N° de BL / PV rattachés avec leurs dates (`com_facture_bl`) lorsque la facture provient d'un ou plusieurs BL** ; tableau détaillé (Code, Désignation, Qté, Unité, PU HT, Remise, Net HT, TVA %) ; mentions d'attestation de suspension TVA + N° bon de commande visé si `vat_suspension_applied = true` ; tableau récapitulatif **Ventilation TVA par taux** ; FODEC ; Timbre Fiscal ; Pénalité de retard (si > 0) ; **Net à payer TTC en chiffres et en toutes lettres (FR et/ou AR selon langue)** ; tableau de l'échéancier de paiement.

### 5.5 Avoirs Clients (`PROC-04` — `com_avoir`)
- **Types & Rattachement :**
  - `type_avoir` : `FULL` (annulation totale) ou `PARTIAL` (avoir partiel).
  - `nature_avoir` : `QUANTITE` (retour marchandise / correction quantité) ou `FINANCIER` (remise commerciale a posteriori / geste commercial).
  - Rattachement via `com_avoir_facture` à **une ou plusieurs factures `VALIDEE`** appartenant au **même `(tenant_id, client_id)`** (`400 Bad Request`, `ERR-AV-INVOICE-MISMATCH` sinon).
- **Contrôle plafond strict (`ERR-AV-EXCEEDS-INVOICE`) :**
  Pour chaque facture liée `f` :
  $$\sum_{\text{avoirs validés sur } f} \text{montant\_affecte\_tnd} + \text{nouveau\_montant\_affecte\_tnd} \le f.\text{net\_a\_payer\_ttc}$$
  De plus, `SUM(allocations[].montant_affecte_tnd) === avoir.total_ttc`.
- **Traitement du Timbre Fiscal (`@repo/fiscal-tn`) :**
  - Passé à `calculateDocumentTotals` via `credit_note_options` :
    - `credit_note_type = type_avoir` (`FULL` | `PARTIAL`)
    - `original_stamp_duty_charged` déduit de la facture principale liée
    - `refund_stamp_duty` : par défaut `true` sur `FULL` (si timbre perçu à l'origine), `false` sur `PARTIAL`, surchargeable explicitement avant validation.
- **Option `reouvrir_source_pour_refacturation` — Généralisation aux 3 sources amont (`Devis`, `BC`, `BL`) & Anti-Impasse :**
  - Permet de distinguer explicitement un avoir de **correction / regroupement de factures** (`reouvrir_source_pour_refacturation = true`, réouvrant les sources amont Devis / BC / BL pour refacturation) d'un avoir de **retour marchandise ou geste commercial** (`reouvrir_source_pour_refacturation = false`, valeur par défaut laissant les sources clôturées).
  - **Conditions d'éligibilité strictes (`ERR-AVO-REOPEN-NO-SOURCE`) :** la réouverture des sources (`reouvrir_source_pour_refacturation = true` ou appel au rattrapage `POST /api/sales/credit-notes/{id}/reopen-sources`) n'est autorisée **que si** :
    1. Au moins une ligne de facture créditée dispose d'un **`bl_ligne_id`**, d'un **`commande_ligne_id`** **ou** d'un **`devis_ligne_id`**, **et**
    2. Il s'agit d'un avoir **`FULL`** (annulation totale de facture) ou d'un avoir **`PARTIAL`** quantitatif portant sur des quantités liées à `com_avoir_ligne.facture_ligne_id`.
  - **Rejet systématique (`400 Bad Request`, `ERR-AVO-REOPEN-NO-SOURCE`) :** tout avoir financier pur (`nature_avoir = FINANCIER`) sans lien quantité/ligne (`facture_ligne_id`), ou portant uniquement sur des factures vierges sans aucun lien BL, Commande ni Devis (lesquelles se débloquent via la duplication en 1 clic `POST /api/sales/invoices/{id}/duplicate`), est rejeté avec `ERR-AVO-REOPEN-NO-SOURCE` dès la création (`POST`), la modification (`PATCH`), la validation (`POST .../validate`) ou le rattrapage (`POST .../reopen-sources`).
  - **Mutabilité & Verrou anti-double exécution :** `reouvrir_source_pour_refacturation` n'est modifiable que tant que l'avoir est en brouillon (`statut === EN_COURS`), puis figé à la validation (`409 Conflict` sinon). Dès que la réouverture a été exécutée (à la validation ou en rattrapage), `com_avoir.sources_reouvertes` passe à `true` avec `sources_reouvertes_at` et `sources_reouvertes_par`, **interdisant strictement toute seconde réouverture** (`409 Conflict`, `ERR-AVO-SOURCES-ALREADY-REOPENED`).
- **Moteur atomique de réouverture des sources (partagé entre validation et rattrapage a posteriori) :**
  Exécuté dans une **transaction ACID** sous verrou `SELECT ... FOR UPDATE` sur l'avoir, les lignes de BL, BL, lignes de commandes, lignes de devis et devis impactés :
  1. Contrôle `com_avoir.sources_reouvertes === false` (sinon `409 Conflict`, `ERR-AVO-SOURCES-ALREADY-REOPENED`) et vérifie qu'au moins une ligne créditée possède un `bl_ligne_id`, `commande_ligne_id` ou `devis_ligne_id` (sinon `400 Bad Request`, `ERR-AVO-REOPEN-NO-SOURCE`).
  2. Parcourt chaque `com_facture_ligne` créditée (toutes les lignes des factures imputées si `type_avoir === FULL`, ou chaque `com_avoir_ligne` liée via `facture_ligne_id` si `type_avoir === PARTIAL`) :
     - **Si `bl_ligne_id` présent (`BL → Facture`) :** décrémente `com_bon_livraison_ligne.qte_facturee = MAX(0.000, qte_facturee - quantite_creditee)` (plancher `0.000`) et recalcule `com_bon_livraison.statut` :
       - **`VALIDE`** si toutes ses lignes ont `qte_facturee === 0.000` (`SUM(qte_facturee) === 0`) ;
       - **`FACTURE_PARTIELLEMENT`** si `0 < SUM(qte_facturee) < SUM(qte_livree)` ;
       - **`FACTURE`** sinon (`SUM(qte_facturee) >= SUM(qte_livree)`).
     - **Si `commande_ligne_id` présent (`BC → BL → Facture` ou `BC → Facture` directe) :** décrémente `com_commande_ligne.qte_facturee = MAX(0.000, qte_facturee - quantite_creditee)` (plancher `0.000`). ***Règle invariante :* ne touche jamais à `com_devis_ligne.qte_commandee` puisque le Bon de Commande existe toujours.**
     - **Si `devis_ligne_id` présent ET `commande_ligne_id` absent (`Devis → Facture` directe) :** décrémente `com_devis_ligne.qte_facturee_directe = MAX(0.000, qte_facturee_directe - quantite_creditee)` (plancher `0.000`) et recalcule `com_devis.statut` :
       - **`VALIDE`** si toutes les lignes du devis ont `qte_commandee === 0.000` **et** `qte_facturee_directe === 0.000` ;
       - **`CONVERTI_PARTIELLEMENT`** si au moins une ligne a un reliquat `> 0.000` (`quantite - qte_commandee - qte_facturee_directe > 0`) ;
       - **`CONVERTI`** sinon.
  3. Marque atomiquement `com_avoir.sources_reouvertes = true`, `sources_reouvertes_at = now()`, `sources_reouvertes_par = user_id` (et `motif_reouverture_sources = motif` lors d'un rattrapage a posteriori).
  4. Recalcule `ref_client.encours_consomme_tnd` sous verrou `SELECT ... FOR UPDATE` sur `ref_client` (zéro double comptage, zéro dérive).
  5. Les documents sources ainsi réouverts (BL, BC ou Devis) redeviennent immédiatement éligibles à la facturation (`from-delivery-notes`, `from-order`, `from-quote`) pour leur nouveau reliquat disponible.
- **Validation & Lettrage atomique (`POST /api/sales/credit-notes/{id}/validate`, requiert `credit_note:validate`) :**
  1. Vérifie exercice fiscal `OPEN`, re-vérifie l'éligibilité de `reouvrir_source_pour_refacturation` (`ERR-AVO-REOPEN-NO-SOURCE` le cas échéant) et contrôle le plafond `SUM(avoirs) <= facture.net_a_payer_ttc` sous verrou sur les factures liées.
  2. Attribue le numéro séquentiel continu sans trou (`AV-AAAA-NNNNN`).
  3. Fige les snapshots et montants en lettres FR/AR.
  4. Met à jour pour chaque facture liée (un avoir n'est **jamais** un règlement : il n'incrémente jamais `montant_regle_tnd`) :
     - Incrémente `montant_avoirs_tnd = montant_avoirs_tnd + montant_affecte_tnd` et recalcule l'invariant `reliquat_tnd = max(0.000, net_a_payer_ttc - montant_avoirs_tnd - montant_regle_tnd)`.
     - **Cas 1 — Avoir Total (ou cumul d'avoirs couvrant 100 % du `net_a_payer_ttc` avec `montant_regle_tnd === 0.000`) :**
       - `com_facture.statut` passe à **`ANNULEE_PAR_AVOIR`**.
       - `com_facture.statut_reglement` passe à **`ANNULEE_PAR_AVOIR`** (jamais `REGLEE_TOTALEMENT`).
       - `com_facture.reliquat_tnd` passe à `0.000` et toutes les tranches non réglées de `com_echeancier_paiement` passent au statut **`ANNULEE`**.
     - **Cas 2 — Avoir Partiel (`0 < montant_avoirs_tnd < net_a_payer_ttc`) :**
       - `com_facture.statut` reste **`VALIDEE`**.
       - `com_facture.reliquat_tnd` est décrémenté du montant de l'avoir.
       - `com_facture.statut_reglement` est recalculé **uniquement au regard des règlements réels** (`montant_regle_tnd`) et du reliquat net :
         - Si `montant_regle_tnd === 0.000` et `reliquat_tnd > 0.000` → reste **`NON_REGLEE`** (jamais `REGLEE_PARTIELLEMENT`).
         - Si `montant_regle_tnd > 0.000` et `reliquat_tnd > 0.000` → **`REGLEE_PARTIELLEMENT`**.
         - Si `montant_regle_tnd > 0.000` et `reliquat_tnd === 0.000` → **`REGLEE_TOTALEMENT`**.
  5. **Réouverture atomique des sources (si `reouvrir_source_pour_refacturation === true`) :**
     - Si `reouvrir_source_pour_refacturation === false` (défaut) : aucune modification sur `com_bon_livraison`, `com_bon_livraison_ligne.qte_facturee`, `com_commande_ligne.qte_facturee`, `com_devis_ligne.qte_facturee_directe` ni `com_devis.statut` (`sources_reouvertes` reste `false`).
     - Si `reouvrir_source_pour_refacturation === true` : exécute dans la **même transaction ACID** le moteur atomique de réouverture des sources ci-dessus (`BL`, `BC`, `Devis` + `sources_reouvertes = true` + `sources_reouvertes_at` + `sources_reouvertes_par`).
  6. **Recalcul final de `ref_client.encours_consomme_tnd` :** exécuté en fin de transaction sous verrou `SELECT ... FOR UPDATE` sur `ref_client`, garantissant l'absence totale de double comptage ou de dérive d'encours entre l'annulation par avoir et la validation ultérieure d'une nouvelle facture sur les sources réouvertes.
  7. Passe l'avoir au statut `VALIDEE` (`LETTRE` / `VALIDE`) et publie `commercial.credit_note.validated` sur Kafka en incluant `reouvrirSourcePourRefacturation` (`boolean`), `sourcesReouvertes` (`boolean`), `reopenedDeliveryNoteIds` (`UUID[]`), `reopenedOrderIds` (`UUID[]`) et `reopenedQuoteIds` (`UUID[]`).
- **Action de rattrapage a posteriori sur un Avoir déjà validé (`POST /api/sales/credit-notes/{id}/reopen-sources`, requiert `credit_note:reopen_sources`) :**
  - Permet de débloquer un avoir validé par erreur sans avoir coché l'option de réouverture en brouillon.
  - Exige un champ **`motif`** obligatoire d'au moins **10 caractères** (`400 Bad Request` sinon).
  - **Conditions strictes :**
    1. L'avoir appartient au même `tenant_id` (`404 Not Found` sinon) et est validé (`statut === VALIDEE` / `VALIDE` / `LETTRE`, sinon `409 Conflict`, `ERR-SALES-INVALID-TRANSITION`).
    2. **`sources_reouvertes === false`** (sinon `409 Conflict`, **`ERR-AVO-SOURCES-ALREADY-REOPENED`**).
    3. Au moins une ligne de facture créditée dispose d'un `bl_ligne_id`, `commande_ligne_id` ou `devis_ligne_id` et l'avoir est `FULL` ou `PARTIAL` quantitatif avec `facture_ligne_id` (sinon `400 Bad Request`, `ERR-AVO-REOPEN-NO-SOURCE`).
  - Exécute exactement le même **moteur atomique de réouverture des sources** (`BL`, `BC`, `Devis`), met à jour `sources_reouvertes = true`, `sources_reouvertes_at = now()`, `sources_reouvertes_par = user_id`, `motif_reouverture_sources = motif`, recalcule `ref_client.encours_consomme_tnd`, et publie l'événement Kafka **`commercial.credit_note.sources_reopened`**.

---

## 6. Catalogue des Codes d'Erreur Métier (`03-sales-flow`)

| Code | HTTP | Contexte |
| :--- | :-: | :--- |
| `ERR-SALES-FISCAL-YEAR-CLOSED` | `400` | `date_document` hors exercice fiscal `OPEN` du tenant |
| `ERR-SALES-NO-ACTIVE-PRICE` | `400` | Aucun tarif actif trouvé pour un article à prix verrouillé en facturation |
| `ERR-SALES-INVALID-TRANSITION` | `409` | Transition d'état interdite pour le statut actuel du document |
| `ERR-DEV-NOT-EDITABLE` | `409` | Modification tentée sur un devis dont `statut !== EN_COURS` |
| `ERR-DEV-EXPIRED` / `ERR-CMD-002` | `409` | Tentative de conversion d'un devis expiré (`date_expiration < date_document`) en commande ou facture directe sans déblocage tracé (`expiration_debloquee = false`) |
| `ERR-DEV-ALREADY-CONVERTED` | `409` | Devis déjà totalement converti en commande(s) et/ou facture(s) directe(s) (`reliquat_devis === 0` sur toutes les lignes) |
| `ERR-CMD-EXCEEDS-QUOTE` | `400` | Quantité commandée supérieure au reliquat disponible de la ligne devis (`quantite - qte_commandee - qte_facturee_directe`) |
| `ERR-FAC-EXCEEDS-QUOTE` | `400` | Quantité facturée directement depuis le devis supérieure au reliquat disponible de la ligne devis (`quantite - qte_commandee - qte_facturee_directe`) |
| `ERR-FAC-VALANT-BL-CONFLICT` | `400` | Tentative d'activer `valant_bl = true` sur une facture rattachée à un ou plusieurs BL (`com_facture_bl` non vide) |
| `ERR-CMD-001` | `403` | Création commande interdite : client `BLOQUE_RECOUVREMENT`, `CONTENTIEUX` ou `INACTIF` |
| `ERR-CMD-CREDIT-BLOCKED` | `409` | Action facturation/livraison bloquée tant que la commande est `BLOQUEE_ENCOURS` |
| `ERR-CMD-SELF-APPROVE-FORBIDDEN` | `403` | Le valideur d'annulation de commande ne peut pas être le demandeur |
| `ERR-CMD-OVER-INVOICING` | `400` | Quantité à facturer supérieure au reliquat facturable de la ligne commande |
| `ERR-CMD-OVER-INVOICING-WITH-BL` | `409` | Tentative de facturation directe depuis commande dépassant le reliquat non couvert par des BL validés en attente de facturation |
| `ERR-BL-EXCEEDS-ORDER` | `400` | Quantité livrée sur le BL supérieure au reliquat livrable de la ligne commande (`qte_commandee - qte_livree - qte_soldee`) |
| `ERR-BL-MIXED-CLIENTS` | `400` | BL multi-commandes rejeté : les lignes de commandes sélectionnées n'appartiennent pas toutes au même `client_id` que le BL |
| `ERR-BL-CLIENT-BLOCKED` | `403` | Création d'un BL direct interdite : client `BLOQUE_RECOUVREMENT`, `CONTENTIEUX` ou `INACTIF` |
| `ERR-BL-ALREADY-INVOICED` | `409` | Annulation BL impossible : au moins une ligne déjà facturée ou une facture (même brouillon) rattachée via `com_facture_bl` |
| `ERR-FAC-BL-MIXED-CLIENTS` | `400` | Consolidation multi-BL rejetée : les BL sélectionnés n'appartiennent pas tous au même `client_id` |
| `ERR-FAC-BL-NOT-VALIDATED` | `400` | Consolidation multi-BL rejetée : un ou plusieurs BL ne sont pas au statut `VALIDE` ou `FACTURE_PARTIELLEMENT` |
| `ERR-FAC-BL-REQUIRED-FOR-GOODS` | `400` | `BL_OBLIGATOIRE_POUR_BIENS = true` : facturation directe sans BL interdite pour un article bien matériel |
| `ERR-FAC-PRICE-LOCKED` | `400` | Tentative de modification manuelle d'un PU HT verrouillé (`prix_verrouille_facture = true`) |
| `ERR-FAC-PENALTY-LOCKED` | `403` | Surcharge de pénalité interdite (`formule.modifiable_facture = false`) |
| `ERR-FAC-IMMUTABLE` | `409` | Tentative de modification/suppression d'une facture `VALIDEE` |
| `ERR-FAC-IMMUTABLE-USE-CREDIT-NOTE` | `409` | Annulation de validation impossible (règlement ou avoir existant) : émettre un Avoir |
| `ERR-AV-INVOICE-MISMATCH` | `400` | Facture rattachée non validée ou appartenant à un autre client/tenant |
| `ERR-AV-EXCEEDS-INVOICE` | `400` | Cumul des avoirs affectés supérieur au `net_a_payer_ttc` de la facture |
| `ERR-AVO-REOPEN-NO-SOURCE` | `400` | Réouverture des sources (`reouvrir_source_pour_refacturation = true` ou `POST .../reopen-sources`) interdite : avoir financier pur sans lien quantité/ligne ou facture(s) vierge(s) sans aucun Devis, Commande ni BL rattaché |
| `ERR-AVO-SOURCES-ALREADY-REOPENED` | `409` | Tentative de réouverture des sources sur un avoir dont `sources_reouvertes === true` (double exécution strictement interdite) |
| `ERR-CONCURRENCY-CONFLICT` | `409` | `version_lock` obsolète lors d'un `PATCH` |

---

## 7. Permissions RBAC & Événements Kafka

### 7.1 Extension du Catalogue Global `Permission` (`apps/auth-service` — Module `SALES`)

| Code Permission | Type | Module | Clé i18n (`label_key`) | Portée |
| :--- | :---: | :--- | :--- | :--- |
| `menu:sales` *(existant)* | `MENU` | `SALES` | `permissions.sales.menuSales` | Accès au menu parent **Ventes** |
| `sales:read` | `ACTION` | `SALES` | `permissions.sales.read` | Consultation listes, détails, PDF et résolution tarifaire |
| `quote:create` *(existant)* | `ACTION` | `SALES` | `permissions.sales.quoteCreate` | Création, édition brouillon, soumission, révision `vN+1` de Devis |
| `quote:validate` | `ACTION` | `SALES` | `permissions.sales.quoteValidate` | Validation ou rejet d'un Devis |
| `sales.quotes.unlock_expired` | `ACTION` | `SALES` | `permissions.sales.quoteUnlockExpired` | Déblocage motivé d'un Devis expiré pour autoriser sa conversion en commande(s) |
| `order:create` | `ACTION` | `SALES` | `permissions.sales.orderCreate` | Création de Commande (directe ou conversion Devis) |
| `order:unblock_credit` | `ACTION` | `SALES` | `permissions.sales.orderUnblockCredit` | Déblocage manuel d'une commande `BLOQUEE_ENCOURS` |
| `order:close_cancel` | `ACTION` | `SALES` | `permissions.sales.orderCloseCancel` | Solde manuel, demande et validation hiérarchique d'annulation de Commande |
| `delivery_note:create` | `ACTION` | `SALES` | `permissions.sales.deliveryNoteCreate` | Création (directe ou depuis Commande) et édition brouillon d'un Bon de Livraison / PV de Réception |
| `delivery_note:validate` | `ACTION` | `SALES` | `permissions.sales.deliveryNoteValidate` | Validation définitive d'un Bon de Livraison / PV de Réception (numéro sans trou, MAJ commande/encours) |
| `delivery_note:cancel` | `ACTION` | `SALES` | `permissions.sales.deliveryNoteCancel` | Annulation motivée d'un Bon de Livraison validé non facturé |
| `invoice:create` *(existant)* | `ACTION` | `SALES` | `permissions.sales.invoiceCreate` | Création, édition brouillon et duplication (`POST .../duplicate`) de Facture (vierge, depuis Devis, depuis Commande ou consolidée depuis 1..N BL) |
| `invoice:validate` *(existant)* | `ACTION` | `SALES` | `permissions.sales.invoiceValidate` | Validation définitive et figement légal d'une Facture |
| `invoice:cancel_validation` | `ACTION` | `SALES` | `permissions.sales.invoiceCancelValidation` | Annulation de validation d'une Facture avant tout règlement/avoir |
| `credit_note:create` *(existant)* | `ACTION` | `SALES` | `permissions.sales.creditNoteCreate` | Création et édition brouillon d'Avoir |
| `credit_note:validate` | `ACTION` | `SALES` | `permissions.sales.creditNoteValidate` | Validation et lettrage définitif d'un Avoir |
| `credit_note:reopen_sources` | `ACTION` | `SALES` | `permissions.sales.creditNoteReopenSources` | Rattrapage motivé a posteriori : réouverture des documents sources (Devis / BC / BL) sur un Avoir déjà validé |

### 7.2 Événements Kafka (`commercial.events` → `audit-service`)
Conformément à [kafka-events.yaml](../../../04-contracts/kafka-events.yaml), tous les événements portent l'enveloppe standard `@repo/events` (`event_id`, `event_type`, `event_version`, `timestamp`, `tenant_id`, `user_id`, `correlation_id`, `payload`) :
- **Devis :** `commercial.quote.created`, `commercial.quote.submitted`, `commercial.quote.validated`, `commercial.quote.rejected`, `commercial.quote.expired`, `commercial.quote.expiration_unlocked`, `commercial.quote.converted`
- **Commandes :** `commercial.order.created`, `commercial.order.credit_blocked`, `commercial.order.credit_unblocked`, `commercial.order.closed`, `commercial.order.cancelled`
- **Bons de Livraison / PV :** `commercial.delivery_note.created`, `commercial.delivery_note.validated`, `commercial.delivery_note.cancelled`, `commercial.delivery_note.invoiced`
- **Factures :** `commercial.invoice.created`, `commercial.invoice.validated`, `commercial.invoice.validation_cancelled`
- **Avoirs :** `commercial.credit_note.created`, `commercial.credit_note.validated`, `commercial.credit_note.sources_reopened`

---

## 8. Spécification UI & UX Haute Ergonomie (`apps/erp-web`)

Conçue comme un **poste de travail quotidien haute fréquence** pour commerciaux, ADV et comptables, en conformité absolue avec [06-ui-i18n-theming.md](../../../../.agent/rules/06-ui-i18n-theming.md) et [design-system.md](../../../01-architecture/design-system.md) :
- **Zéro texte en dur** (namespaces i18n `sales`, `fiscal`, `common`, `errors` — FR & AR complet).
- **Propriétés logiques Tailwind exclusives** (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `border-s`), icônes directionnelles `rtl:rotate-180`, `<DirectionProvider dir={dir}>`.
- **Isolation LTR stricte (`dir="ltr" className="tabular-nums"`)** sur tous les montants TND (3 décimales), quantités, taux, numéros de documents légaux (`DEV-*`, `CMD-*`, `BL-*`, `FAC-*`, `AV-*`), codes articles et Matricules Fiscaux (MF), même en mode Arabe RTL.
- **Tokens sémantiques Clair / Sombre exclusivement** + **4 états UI obligatoires** (*Loading Skeleton*, *Empty State*, *Error State + Réessayer*, *Success*).

### 8.1 Navigation Dédiée — Menu Parent Sidebar « Ventes » (`المبيعات`)
- Nouveau menu accordéon dépliable **« Ventes »** dans la Sidebar (positionné juste après **Accueil**, avant **Paramétrage** et **Sécurité**) :
  - **Devis** (`/sales/quotes`) — badge compteur discret si devis `EN_VALIDATION`
  - **Commandes** (`/sales/orders`) — badge compteur Amber/Rose discret si commandes `BLOQUEE_ENCOURS` ou `EN_ANNULATION`
  - **Bons de Livraison** (`/sales/delivery-notes`) — badge compteur discret si BL validés en attente de facturation (`VALIDE` / `FACTURE_PARTIELLEMENT`)
  - **Factures** (`/sales/invoices`) — badge compteur discret si factures `A_VALIDER`
  - **Avoirs** (`/sales/credit-notes`)
- **Visibilité RBAC :** rendu dans le DOM uniquement si l'utilisateur détient `menu:sales` et au moins une permission `sales:read` ou `*:create`/`*:validate`. Deep-link auto-ouvert sur toute route `/sales/*`.

### 8.2 Vues Listes Orientées Action (Devis, Commandes, Bons de Livraison, Factures, Avoirs)
Chaque liste partage une architecture cohérente haute densité :
1. **Bandeau de 4 KPIs synthétiques (en haut de page) :**
   - *Devis :* Montant en cours (TND), À valider (nb), Taux de conversion (%), Total validé du mois (TND).
   - *Commandes :* Encours commandes ouvertes (TND), Bloquées encours (nb, alerte Rose), En attente annulation (nb), Total du mois (TND).
   - *Bons de Livraison :* BL du mois (nb), À facturer (nb + montant TND), Facturés partiellement (nb), PV de Réception (nb).
   - *Factures :* CA TTC du mois (TND), À valider (nb), Impayées / Échues (TND, alerte Rose — **exclut** les factures `ANNULEE_PAR_AVOIR`), Encaissées (TND — **exclut** les factures `ANNULEE_PAR_AVOIR`, basé sur les règlements réels).
   - *Avoirs :* Total avoirs du mois (TND), Brouillons (nb), Lettrés (nb), Impact net client (TND).
2. **Barre d'onglets filtres rapides en 1 clic :**
   - *Devis / Commandes / Avoirs :* *Tous* | *Brouillons / En cours* | *À valider* | *Validés* | *Bloqués / Expirés* (avec compteurs `tabular-nums`).
   - *Bons de Livraison :* *Tous* | *Brouillons* | *À facturer (`VALIDE`)* | *Facturés partiellement* | *Facturés* | *Annulés* + filtre rapide par type (`BON_LIVRAISON` / `PV_RECEPTION`).
   - *Factures :* *Toutes* | *Brouillons* | *À valider* | *Impayées / Échues* | *Réglées* | ***Annulées par avoir*** (onglet/filtre dédié ; les factures `ANNULEE_PAR_AVOIR` n'apparaissent **jamais** dans *Réglées* ni dans *Impayées / Échues*).
3. **Barre d'actions « Split Button » (Mode « Tirage » / Pull) sur les 3 écrans de liste :**
   Le bouton simple « Nouveau » est remplacé par un **Split Button** accessible au clavier et compatible FR/AR RTL (primitive Radix `DropdownMenu` via `@repo/ui`, bordures/rayons logiques `rounded-s-md` / `rounded-e-md`, séparateur vertical, icône chevron `▾`) sur les listes **Commandes**, **Bons de Livraison** et **Factures** :
   - **Commandes Clients (`/sales/orders`) :**
     - Clic principal : **`+ Nouvelle Commande`** → ouvre immédiatement le workspace d'une commande vierge (`/sales/orders/new`).
     - Menu flèche `▾` : *Commande vierge* | *Depuis un Devis* (ouvre la modale de tirage Devis).
   - **Bons de Livraison (`/sales/delivery-notes`) :**
     - Clic principal : **`+ Nouveau BL / PV`** → ouvre immédiatement le workspace d'un BL / PV vierge (`/sales/delivery-notes/new`).
     - Menu flèche `▾` : *BL / PV vierge* | *Depuis une ou plusieurs Commandes* (ouvre la modale de tirage Commandes).
   - **Factures Clients (`/sales/invoices`) :**
     - Clic principal : **`+ Nouvelle Facture`** → ouvre immédiatement le workspace d'une facture vierge (`/sales/invoices/new`).
     - Menu flèche `▾` : *Facture vierge* | *Depuis un Devis* | *Depuis une Commande* | *Depuis un ou plusieurs BL* (ouvre la modale de tirage correspondante).
4. **Modale / Tiroir de sélection unifié (Mode « Tirage » / Pull) :**
   - **Filtre Client** en haut de la modale ; en mode multi-documents (*multi-commandes* ou *multi-BL*), dès que le 1er document est coché, le filtre Client se **verrouille automatiquement** sur le client de ce 1er document (interdisant le mélange de clients dès l'UI).
   - **Recherche instantanée** (N° document, **`N° BC Client`**, Raison sociale / Code Client, Matricule Fiscal) avec **focus clavier automatique** à l'ouverture de la modale.
   - **Affichage des lignes éligibles** (convertibles / livrables / facturables) **pré-cochées à 100 % du reliquat disponible**, avec quantités éditables **plafonnées au reliquat en temps réel** (validation immédiate, `dir="ltr" tabular-nums`).
   - **Champ `N° BC Client` (`reference_bc_client`)** directement accessible en haut de la modale lors d'un tirage **`Devis → Commande`**.
5. **Barre de recherche & filtres combinés :**
   - Recherche instantanée debounced (N° document, **`N° BC Client` / `reference_bc_client`** sur Commandes, Code/Raison sociale Client, Matricule Fiscal) + sélecteur de période (`date_debut`..`date_fin`) + filtre client/commercial.
6. **DataTable `@tanstack/react-table` avec actions contextuelles directes en ligne :**
   - Badges sémantiques normés (Emerald = Validé/Payé/Converti/Facturé, Sky = Brouillon/En cours, Amber = À valider/Partiel/Expiré, Rose = Bloqué/Rejeté/Échu/Annulé, badge dédié **« Annulée par avoir »** FR / AR pour `ANNULEE_PAR_AVOIR`, badge distinct `BL` / `PV` sur les bons de livraison).
   - Sur la liste **Bons de Livraison** : **sélection multiple par cases à cocher** sur les lignes `VALIDE` / `FACTURE_PARTIELLEMENT` + **barre/bouton flottant contextuel « Facturer les N BL sélectionnés »** (activé sous permission `invoice:create`, avec contrôle instantané d'homogénéité client avant appel à `POST /api/sales/invoices/from-delivery-notes`).
   - Sur toute facture `VALIDEE` ayant `montant_avoirs_tnd > 0`, affichage d'un **indicateur discret du montant déjà crédité par avoir** (`dir="ltr" tabular-nums`) en complément du reliquat net à régler (`reliquat_tnd`), aussi bien dans la liste que dans le récapitulatif financier du workspace Facture.
   - Boutons/menu d'action rapide sans quitter la liste : *Convertir en commande*, *Réviser vN+1*, *Débloquer encours*, ***Livrer (Créer BL)*** (sur Commandes `EN_COURS` / `LIVREE_PARTIELLEMENT`), *Facturer*, *Créer Avoir*, ***Dupliquer en nouvelle facture*** (sur Factures `ANNULEE_PAR_AVOIR`, `VALIDEE` et `ANNULEE`, filtré par `<Can permission="invoice:create">`, appelant `POST /api/sales/invoices/{id}/duplicate` et redirigeant directement vers le nouveau brouillon `/sales/invoices/:newId`), *Télécharger PDF* (avec option Valorisé / Non valorisé sur BL).

### 8.3 Éditeur de Document Commercial « Zéro Friction » (Workspace Plein Écran)
Toute création/édition/consultation de Devis, Commande, Bon de Livraison / PV, Facture ou Avoir s'ouvre dans un **workspace plein écran dédié** (`/sales/quotes/new`, `/sales/quotes/:id`, `/sales/orders/:id`, `/sales/delivery-notes/new`, `/sales/delivery-notes/:id`, `/sales/invoices/:id`, `/sales/credit-notes/:id`) — **jamais dans une petite modale étroite** :

1. **Topbar collante (`sticky top-0 z-20`) :**
   - Bouton retour (`rtl:rotate-180`), N° du document (`dir="ltr" tabular-nums`), badge version (`v1`, `v2` sur Devis), **stepper visuel horizontal du cycle de vie** mettant en évidence l'étape courante.
   - Boutons d'actions primaires contextuels filtrés par `<Can>` : *Enregistrer brouillon* (`Ctrl+S`), *Soumettre*, *Valider* (avec `AlertDialog` de confirmation irréversible sur Facture/Avoir), ***Dupliquer en nouvelle facture*** (sur le workspace Facture pour les factures `ANNULEE_PAR_AVOIR`, `VALIDEE` et `ANNULEE`, filtré par `invoice:create`, redirigeant directement vers le nouveau brouillon), *Aperçu PDF*.
2. **En-tête intelligent & compact (grille 2 colonnes) :**
   - **Combobox Client avec autocomplétion instantanée** (recherche par Code, Raison sociale, MF). Dès la sélection :
     - **Jauge visuelle d'encours client :** barre de progression `(encours_consomme + document_ttc) / encours_autorise` avec valeurs exactes `dir="ltr" tabular-nums` et code couleur sémantique (Emerald `< 80 %`, Amber `80–100 %`, Rose `> 100 %`).
     - **Badge fiscal client :** affiche immédiatement le régime (`TVA Standard`, `Suspension TVA valide jusqu'au JJ/MM/AAAA`, ou alerte Rose `Suspension TVA expirée le JJ/MM/AAAA`, plus badges `Exonéré FODEC` / `Exonéré Timbre`).
     - Blocage immédiat et message explicite sur Commande si `client.statut IN (BLOQUE_RECOUVREMENT, CONTENTIEUX)`.
   - Métadonnées document : `date_document`, `date_livraison_prevue` / `duree_validite_jours`, **`reference_bc_client`** (`N° BC Client`, champ texte optionnel `dir="ltr"` sur Commande, affiché également dans la liste Commandes et en lecture seule/résumé sur BL & Factures), `modalite_paiement_id` (pré-remplie depuis client), `formule_penalite_id` (sur Commande/Facture), switch `convertir_fiche_tarif` (sur Devis).
   - **Spécificité Workspace Facture — Option `Facture valant Bon de Livraison` (`valant_bl`) :**
     - Switch / case à cocher explicite *« Facture valant Bon de Livraison »* (`فاتورة تقوم مقام وصل تسليم` en AR) dans l'en-tête du workspace Facture.
     - Pré-coché automatiquement à `true` lorsque la facture est créée vierge, depuis un Devis, ou depuis une Commande sans BL (`ORDER_REMAINING`) et contient au moins un article de nature/type matériel (non-service) ; librement modifiable tant que le statut est brouillon (`EN_COURS`).
     - **Désactivé et forcé à `false`** (avec infobulle explicative) dès que la facture est rattachée à un ou plusieurs BL (`com_facture_bl` non vide).
   - **Spécificités Workspace Bon de Livraison / PV de Réception :**
     - **Switch de mode `Bon de Livraison` / `PV de Réception`** : en mode `BON_LIVRAISON`, affiche la section logistique (`adresse_livraison`, `transporteur`, `immatriculation_vehicule`, `nom_chauffeur`) et la colonne optionnelle `N° Série / Lot` dans la grille ; en mode `PV_RECEPTION`, masque automatiquement ces champs logistiques.
     - **Toggle `Imprimer valorisé` (`imprimer_valorise`)** initialisé depuis `BL_IMPRESSION_VALORISEE_DEFAUT`, et sélecteur rapide *Valorisé / Non valorisé* directement dans le tiroir d'aperçu PDF.
     - **Bouton *« Importer des lignes de commandes »*** (divulgation progressive) : ouvre un tiroir/modale léger n'affichant que les lignes livrables (`qte_commandee - qte_livree - qte_soldee > 0`) du client courant, **groupées par `N° Commande` / `N° BC Client`**, permettant en quelques clics d'alimenter un BL mono- ou multi-commandes.
     - Si issu d'une ou plusieurs commandes : liens cliquables vers la/les commandes d'origine (avec leurs `N° BC Client`) et affichage par ligne du reliquat livrable.

### 8.4 Principes Stricts de Simplicité UI/UX (Divulgation Progressive B2B)
Afin de prendre en charge le découpage B2B (`1 Devis → N Commandes`, `N Commandes → 1 BL`, double facturation par BC ou par BL) sans jamais alourdir les écrans principaux :
- **Sur un Devis (`VALIDE` / `CONVERTI_PARTIELLEMENT` ou `EXPIRE` débloqué) :**
  - Le clic sur ***« Convertir en commande »*** ouvre un **tiroir/modale léger** présentant :
    - le champ **`N° BC Client` (`reference_bc_client`)** en haut ;
    - toutes les lignes avec reliquat disponible **pré-cochées à 100 %** (1 clic pour convertir tout le devis, ou ajustement rapide des cases/quantités pour un BC partiel).
  - Sur un devis expiré non débloqué, un utilisateur disposant de `sales.quotes.unlock_expired` voit l'action contextuelle ***« Débloquer l'expiration »*** (modale avec motif obligatoire `>= 10` caractères).
- **Sur un Bon de Livraison (`BROUILLON`) :**
  - L'écran reste épuré ; le bouton ***« Importer des lignes de commandes »*** expose uniquement les lignes livrables du client groupées par `N° Commande` / `N° BC Client`.
- **Sur une Commande (`EN_COURS` / `LIVREE_PARTIELLEMENT` / `LIVREE`) :**
  - Le clic sur ***« Facturer »*** appelle `POST /api/sales/invoices/from-order/{orderId}` en **pré-sélectionnant automatiquement le mode adapté** :
    - `DELIVERED_ONLY` (lignes livrées via BL) si la commande possède des BL validés non facturés ;
    - `ORDER_REMAINING` (reliquat commande) s'il n'existe aucun BL (cas Services).
  - Un **simple sélecteur de mode** (*Lignes livrées par BL* vs *Reliquat commande directe*) n'est affiché **que lorsqu'un choix réel existe** (commande possédant à la fois des quantités livrées non facturées et un reliquat non livré facturable).
3. **Bandeau d'alertes métier contextuelles (en dessous de l'en-tête) :**
   - Alerte non bloquante d'encours sur Devis (`Amber`).
   - Alerte non bloquante de **doublon d'article** sur Commande listant les commandes antérieures ouvertes avec **liens cliquables directs** vers chaque commande concernée.
   - Alerte de suspension TVA expirée (`Amber`/`Rose`) indiquant que la TVA standard sera appliquée.
4. **Grille de saisie des lignes haute vitesse (Clavier-First) :**
   - **Autocomplétion Article ultra-rapide** (Code ou Désignation FR/AR) déclenchant `POST /api/sales/pricing/resolve`.
   - Pré-remplissage instantané : désignation officielle en lecture seule (+ ligne discrète optionnelle `designation_complementaire`), unité, PU HT (`dir="ltr" tabular-nums`), remise par défaut et taux TVA.
   - **Tooltip discret sur le PU HT** indiquant l'origine exacte du tarif (*Fiche tarif Client*, *Tarification Entité DR-TUN*, *Tarif global*, etc.) + **icône cadenas** si `prix_verrouille_facture = true` sur Facture.
   - **Proposition d'éléments liés (`elements_lies_ids`) :** bandeau/chip inline permettant d'injecter en 1 clic les prestations liées (ex. mise en marche).
   - **Alerte inline discrète** (badge Amber) si la remise saisie dépasse le plafond `MIN(sous_famille.remise_max_pct, categorie_client.remise_max_pct)`.
   - **Navigation clavier optimisée :** `Tab` circule sur `Article → Quantité → PU HT (si déverrouillé) → Remise → TVA`, `Entrée` sur la dernière cellule ajoute et focalise automatiquement une nouvelle ligne ; boutons 1 clic *Dupliquer la ligne* et *Supprimer la ligne*.
5. **Pied de document & Récapitulatif Financier temps réel (2 colonnes) :**
   - **Colonne `start` :**
     - Notes / observations commerciales.
     - **Aperçu dynamique de l'échéancier de paiement** (tranches, dates calculées selon `RG-MOD-01`, montants TND `dir="ltr" tabular-nums`).
     - Sur Facture : bloc **Pénalité de retard** affichant la formule liée, le nombre de jours de retard, le montant calculé par AST et (si `modifiable_facture = true`) le champ de surcharge + motif obligatoire.
     - Sur Avoir : **assistant de lettrage multi-factures** (sélection 1..N factures validées du client, contrôle en temps réel du plafond `<= net_a_payer_ttc`, switch `refund_stamp_duty` et option **`reouvrir_source_pour_refacturation`**) :
       - **En brouillon (`EN_COURS`) — Switch *« Réouvrir les documents sources (Devis / BC / BL) pour refacturation »*** (`@repo/ui` `<Switch>` + `<Label>` sans `required` car booléen optionnel à défaut `false`, zéro texte en dur FR/AR, propriétés logiques RTL `ms-*`/`me-*`, tokens sémantiques Light/Dark) : affiché/activé dès que la ou les factures imputées proviennent d'un **Devis**, d'une **Commande (BC)** ou d'un **BL** et que l'avoir est éligible (`FULL` ou `PARTIAL` quantitatif avec lignes liées) ; masqué ou désactivé avec explication i18n sinon, et figé en lecture seule hors brouillon (`statut !== EN_COURS`).
       - **Aide contextuelle courte et explicite** (FR/AR, `text-muted-foreground`) distinguant clairement les deux usages : *coché → correction / regroupement de factures : les documents sources (Devis / BC / BL) redeviennent facturables* ; *décoché → retour marchandise ou remise : les sources restent clôturées*.
       - **Sur un Avoir déjà validé (`VALIDEE` / `VALIDE`) avec `sources_reouvertes === false` et facture imputée issue d'une source amont (Devis / BC / BL) :** affiche le bouton d'action contextuelle ***« Réouvrir les sources pour refacturation »*** filtré par `<Can permission="credit_note:reopen_sources">`. Ce bouton ouvre une modale de confirmation contenant :
         - un **aperçu structuré** des documents (Devis / BC / BL) et quantités qui redeviendront facturables (numéros légaux en `dir="ltr" tabular-nums`) ;
         - le champ **`Motif`** obligatoire (`>= 10` caractères) rendu avec **`<Label required />`**, `aria-required="true"` (zéro `*` en dur dans les fichiers i18n FR/AR) et la légende discrète `* Champs obligatoires` / `* حقول إلزامية` conformément à [06-ui-i18n-theming.md](../../../../.agent/rules/06-ui-i18n-theming.md).
       - **Sur un Avoir validé avec `sources_reouvertes === true` :** affiche un **badge vert discret** (tokens sémantiques Light/Dark, propriétés logiques RTL) listant les **liens cliquables** vers les documents réouverts : Devis (`/sales/quotes/:id`), Commandes (`/sales/orders/:id`) et BL (`/sales/delivery-notes/:id`), chacun avec son numéro légal strictement isolé en `dir="ltr" className="tabular-nums"`.
   - **Colonne `end` (carte récapitulative sticky calculée à chaque frappe via `@repo/fiscal-tn`) :**
     - Total Brut HT, Total Remises, **Total Net HT**, FODEC (1 %), tableau compact de **Ventilation TVA par taux** (Base, Taux, Montant TVA, TVA suspendue le cas échéant), Timbre Fiscal, Pénalité de retard, **Net à Payer TTC** (mis en évidence en `text-xl font-bold tabular-nums` `dir="ltr"`) + **Montant en toutes lettres (FR/AR)**.
6. **Prévisualisation PDF intégrée :**
   - Tiroir `Sheet` large (`w-full sm:max-w-4xl`) ou modale plein écran affichant l'aperçu fidèle du PDF légal tunisien (avec bouton *Télécharger PDF* et *Imprimer*).

---

## 9. Plan d'Implémentation Incrémental Recommandé (Itération 6B — 5 Micro-Lots)

| Micro-Lot | Périmètre Backend (`commercial-service`, `api-gateway`, `auth-service`, `@repo/fiscal-tn`, `@repo/events`) | Périmètre Frontend (`apps/erp-web`) | Critères de clôture |
| :--- | :--- | :--- | :--- |
| **Lot 1 — Moteur Tarifaire & Devis** | Module `sales-pricing` (`/api/sales/pricing/resolve`), `com_sequence_document`, module `sales-quotes`, extension catalogue permissions `SALES` (`auth-service`), conversion Devis → `ref_fiche_tarif`, PDF Devis, événements `commercial.quote.*`. | Menu parent **Ventes** (Sidebar RBAC + badges), socle partagé **Éditeur Document Commercial Zéro Friction** (grille clavier-first, jauge encours, `@repo/fiscal-tn` live), Liste + Workspace Devis + Aperçu PDF. | Tests unitaires cascade tarifaire + `path` entité, tests intégration & cross-tenant Devis, UI FR/AR RTL + Dark/Light. |
| **Lot 2 — Commandes, Encours & Doublons** | Module `sales-orders`, conversion atomique Devis → Commande, contrôle client bloqué, verrou `SELECT FOR UPDATE` sur `ref_client` + blocage auto encours + déblocage tracé, détection doublons articles, solde & annulation hiérarchique (`validated_by != demandeur`), événements `commercial.order.*`. | Liste + Workspace Commandes, bandeau doublons cliquable, modale déblocage encours tracé, workflow solde/annulation motivé. | Tests concurrence encours, anti-auto-approbation annulation, doublons, cross-tenant. |
| **Lot 3 — Factures, Numérotation Légale, Échéancier & PDF** | Fonction `amountToWordsTnd(FR/AR)` dans `@repo/fiscal-tn`, module `sales-invoices`, contrôle exercice `OPEN`, séquence sans trou à la validation, verrouillage `prix_verrouille_facture`, évaluation AST pénalité + surcharge tracée, génération `com_echeancier_paiement`, PDF légal TN complet, immuabilité stricte, événements `commercial.invoice.*`. | Liste + Workspace Factures, cadenas PU verrouillé, panneau pénalité de retard & aperçu échéancier, prévisualisation PDF légal plein écran. | Tests séquence sans trou (concurrence + rejet brouillon), immuabilité `PATCH/DELETE` → `409`, conformité `@repo/fiscal-tn` + PDF légal. |
| **Lot 4 — Avoirs & Lettrage Multi-Factures** | Module `sales-credit-notes`, avoirs `FULL`/`PARTIAL` (quantité/financier), rattachement 1..N factures, contrôle `SUM(avoirs) <= net_a_payer_ttc`, remboursement timbre `@repo/fiscal-tn`, mise à jour atomique reliquat/échéancier/encours, PDF Avoir, événements `commercial.credit_note.*`. | Liste + Workspace Avoirs, assistant sélection factures & lignes à créditer, tableau de lettrage et récapitulatif d'impact solde client. | Tests symétrie Facture/Avoir au millime près, dépassement plafond rejeté, lettrage multi-factures, cross-tenant. |
| **Lot 5 — Bons de Livraison & PV de Réception** | Paramètres `BL_IMPRESSION_VALORISEE_DEFAUT` et `BL_OBLIGATOIRE_POUR_BIENS`, tables `com_bon_livraison`, `com_bon_livraison_ligne`, `com_facture_bl` + `bl_ligne_id`, module `sales-delivery-notes`, permissions `delivery_note:*`, consolidation `POST /api/sales/invoices/from-delivery-notes`, garde-fou anti-double facturation, PDF BL/PV valorisé & non valorisé + N° BL sur PDF Facture, événements `commercial.delivery_note.*`. | Entrée **Bons de Livraison** dans le menu Ventes, bouton **Livrer (Créer BL)** sur Commandes, liste BL avec sélection multiple + bouton flottant **Facturer les N BL sélectionnés**, workspace plein écran avec switch `BL` / `PV de Réception` et toggle PDF Valorisé / Non valorisé. | Tests livraison partielle/totale, consolidation multi-BL, BL direct & encours sans double comptage, annulation BL, anti-double facturation, PDF valorisé/non valorisé, cross-tenant. |
