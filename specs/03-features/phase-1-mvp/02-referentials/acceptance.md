# Critères d'Acceptation — 02 : Paramétrage Métier & Référentiels

```gherkin
Feature: Paramétrage Métier & Référentiels Multi-Tenant (commercial-service & erp-web)

  Background:
    Given deux sociétés actives existent :
      | tenant   | company_name | tax_id          |
      | Tenant A | Alpha SARL   | 1234567/A/M/000 |
      | Tenant B | Beta SA      | 7654321/B/M/000 |
    And "admin-a@alpha.tn" est authentifié dans "Tenant A" avec toutes les permissions du module "REFERENTIALS"
    And "readonly-a@alpha.tn" est authentifié dans "Tenant A" avec uniquement la permission "referentials:read"
    And "admin-b@beta.tn" est authentifié dans "Tenant B" avec toutes les permissions du module "REFERENTIALS"
    And le seed idempotent des paramètres généraux et des types de vocabulaires a été exécuté pour "Tenant A" et "Tenant B"

  # --------------------------------------------------------------------------
  # 1. Isolation Multi-Tenant Stricte
  # --------------------------------------------------------------------------
  Scenario: Isolation cross-tenant stricte en lecture, écriture et tentative d'usurpation tenant_id
    Given "admin-b@beta.tn" a créé un secteur "DR-SFAX" (id "sec-b-1") et un client "CL-00001" (id "cli-b-1") dans "Tenant B"
    When "admin-a@alpha.tn" appelle GET "/api/referentials/sectors"
    Then la réponse a le statut HTTP 200
    And la liste ne contient aucun secteur appartenant à "Tenant B"
    When "admin-a@alpha.tn" appelle GET "/api/referentials/customers/cli-b-1"
    Then la réponse a le statut HTTP 404
    When "admin-a@alpha.tn" appelle PATCH "/api/referentials/sectors/sec-b-1" avec '{"libelle_fr": "Piraté"}'
    Then la réponse a le statut HTTP 404
    And le secteur "DR-SFAX" reste inchangé dans "commercial_db"
    When "admin-a@alpha.tn" appelle POST "/api/referentials/sectors" avec un corps contenant le "tenant_id" de "Tenant B" et code "DR-TUN"
    Then le secteur créé est rattaché exclusivement au "tenant_id" de "Tenant A" issu du header "x-tenant-id"

  # --------------------------------------------------------------------------
  # 2. Unicité normalisée (insensible à la casse) des codes par tenant
  # --------------------------------------------------------------------------
  Scenario: Unicité des codes insensible à la casse par tenant et indépendance inter-tenants
    When "admin-a@alpha.tn" crée un secteur avec code "dr-tun" dans "Tenant A"
    Then la réponse a le statut HTTP 201 et le code stocké est normalisé en "DR-TUN"
    When "admin-a@alpha.tn" tente de créer un second secteur avec code "DR-tun" dans "Tenant A"
    Then la réponse a le statut HTTP 409 Conflict avec le code erreur "ERR-SEC-001"
    When "admin-b@beta.tn" crée un secteur avec le même code "DR-TUN" dans "Tenant B"
    Then la réponse a le statut HTTP 201

  # --------------------------------------------------------------------------
  # 3. Paramètres Généraux — Édition de valeur uniquement
  # --------------------------------------------------------------------------
  Scenario: Consultation, filtrage et édition de valeur uniquement sur les paramètres généraux
    Given le paramètre "STAMP_DUTY_MILLIMES" (type "DECIMAL_MILLIMES", valeur_numerique "1000.000", modifiable true) existe pour "Tenant A"
    And le paramètre "DEFAULT_CURRENCY" (type "STRING", valeur_string "TND", modifiable false) existe pour "Tenant A"
    When "admin-a@alpha.tn" appelle GET "/api/referentials/parameters?search=STAMP"
    Then la réponse a le statut HTTP 200 et retourne "STAMP_DUTY_MILLIMES"
    When "admin-a@alpha.tn" appelle PATCH "/api/referentials/parameters/{id_stamp}" avec '{"valeur_numerique": "1000.000"}'
    Then la réponse a le statut HTTP 200 et la valeur est mise à jour
    When "admin-a@alpha.tn" appelle PATCH "/api/referentials/parameters/{id_currency}" avec '{"valeur_string": "EUR"}'
    Then la réponse a le statut HTTP 403 Forbidden avec le code erreur "ERR-PARAM-IMMUTABLE"
    When "admin-a@alpha.tn" tente POST "/api/referentials/parameters" ou DELETE "/api/referentials/parameters/{id_stamp}"
    Then l'API rejette la requête (HTTP 404 ou 405) car aucune création ni suppression libre n'est exposée
    And sur l'écran "/referentials/parameters" de "apps/erp-web", aucun bouton de création ni de suppression n'est rendu dans le DOM

  # --------------------------------------------------------------------------
  # 4. Vocabulaires — Création indépendante & hiérarchie multi-niveaux par association
  # --------------------------------------------------------------------------
  Scenario: Seed idempotent, création indépendante par TypeVocabulaire et association multi-niveaux inter-types
    When le script de seed des types de vocabulaires est exécuté une seconde fois pour "Tenant A"
    Then aucun doublon n'est créé dans "ref_type_vocabulaire"
    Given deux types de vocabulaires illustratifs "CATEG" et "SCATEG" (ou tout autre couple de types) existent pour "Tenant A"
    When "admin-a@alpha.tn" crée indépendamment "CAT1", "CAT2", "CAT3" dans "CATEG" et "CAT11", "CAT12", "CAT21", "CAT22" dans "SCATEG" sans renseigner de parent
    Then la réponse a le statut HTTP 201 pour chaque création et aucun champ "parent_id" n'est requis
    When "admin-a@alpha.tn" appelle POST "/api/referentials/vocabularies/{id_cat1}/children" avec '{"childIds": ["{id_cat11}", "{id_cat12}"]}'
    Then la réponse a le statut HTTP 201
    And "commercial-service" publie l'événement "commercial.referential.vocabulary_children_linked" sur "commercial.events"
    When "admin-a@alpha.tn" appelle GET "/api/referentials/vocabularies/{id_cat1}/children"
    Then la réponse a le statut HTTP 200 et retourne "CAT11" et "CAT12" avec leur TypeVocabulaire "SCATEG"
    When "admin-a@alpha.tn" associe un vocabulaire existant "CAT111" comme fils de "CAT11" via POST "/api/referentials/vocabularies/{id_cat11}/children"
    Then la réponse a le statut HTTP 201 (hiérarchie récursive multi-niveaux sans limite fixe de profondeur)
    And sur l'écran "/referentials/vocabularies" de "apps/erp-web", chaque ligne propose le bouton "Gérer les fils / Hiérarchie" ouvrant un panneau dédié avec fil d'Ariane, navigation descendante vers les fils d'un fils et zone de sélection multi-choix de vocabulaires existants filtrée par TypeVocabulaire sans formulaire de recréation

  Scenario: Dissociation non destructrice, rejet d'auto-référence, rejet de cycle multi-niveaux et isolation tenant_id
    Given la chaîne hiérarchique "A -> B -> C" existe dans "ref_vocabulaire_hierarchie" pour "Tenant A" (avec "CAT1 -> CAT12" également associé)
    When "admin-a@alpha.tn" appelle DELETE "/api/referentials/vocabularies/{id_cat1}/children/{id_cat12}"
    Then la réponse a le statut HTTP 204
    And le lien "(CAT1, CAT12)" est supprimé de "ref_vocabulaire_hierarchie"
    And "commercial-service" publie l'événement "commercial.referential.vocabulary_child_unlinked" sur "commercial.events"
    And GET "/api/referentials/vocabularies/{id_cat12}" retourne toujours HTTP 200 (le vocabulaire fils n'est pas supprimé)
    When "admin-a@alpha.tn" tente d'associer "A" comme fils de "A" via POST "/api/referentials/vocabularies/{id_a}/children" avec '{"childIds": ["{id_a}"]}'
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-VOC-CYCLE"
    When "admin-a@alpha.tn" tente d'associer "A" comme fils de "C" via POST "/api/referentials/vocabularies/{id_c}/children" avec '{"childIds": ["{id_a}"]}'
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-VOC-CYCLE"
    When "admin-a@alpha.tn" tente d'associer à nouveau "B" comme fils de "A"
    Then la réponse a le statut HTTP 409 Conflict avec le code erreur "ERR-VOC-LINK-DUPLICATE"
    Given un vocabulaire "VOC-B-1" existe dans "Tenant B"
    When "admin-a@alpha.tn" tente d'associer "VOC-B-1" comme fils de "A" ou appelle GET "/api/referentials/vocabularies/{id_voc_b_1}/children"
    Then la réponse a le statut HTTP 404 Not Found sans fuite d'existence inter-tenants

  # --------------------------------------------------------------------------
  # 5. Secteurs / Zones — Type dynamique TYPE_ENTITE, path matérialisé, anti-cycle & immuabilité
  # --------------------------------------------------------------------------
  Scenario: Validation du type d'entité dynamique via Vocabulaire (TYPE_ENTITE) et isolation tenant_id
    Given le seed idempotent de "Tenant A" a pré-peuplé le TypeVocabulaire "TYPE_ENTITE" avec "DIRECTION_CENTRALE", "DIRECTION_REGIONALE", "GOUVERNORAT", "ZONE" et "SECTEUR"
    And un vocabulaire "BMW" appartient au TypeVocabulaire "MARQUE" dans "Tenant A"
    And un vocabulaire "ZONE" (id "voc-type-b") appartient au TypeVocabulaire "TYPE_ENTITE" dans "Tenant B"
    When "admin-a@alpha.tn" appelle POST "/api/referentials/sectors" avec code "GOV-TUNIS", libelle_fr "Gouvernorat de Tunis" et type_entite_id correspondant à "GOUVERNORAT" de "Tenant A"
    Then la réponse a le statut HTTP 201 avec "type_entite_id" renseigné et "path" égal à "/{id_gov_tunis}/"
    When "admin-a@alpha.tn" appelle POST "/api/referentials/sectors" avec type_entite_id égal à l'id de "BMW" (type "MARQUE")
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-SEC-INVALID-TYPE"
    When "admin-a@alpha.tn" appelle POST "/api/referentials/sectors" avec type_entite_id égal à "voc-type-b" (appartenant à "Tenant B")
    Then la réponse a le statut HTTP 404 Not Found sans fuite d'existence inter-tenants

  Scenario: Chemin matérialisé (path), recalcul atomique lors d'un déplacement de sous-arbre, anti-cycle, immuabilité code & UI TreeView
    Given la hiérarchie "DC-NAT" -> "DR-NORD" -> "GOV-TUNIS" -> "ZN-CENTRE" existe dans "Tenant A" ainsi qu'une racine "DR-SUD"
    Then le "path" de "DC-NAT" vaut "/{id_dc_nat}/"
    And le "path" de "DR-NORD" vaut "/{id_dc_nat}/{id_dr_nord}/"
    And le "path" de "GOV-TUNIS" vaut "/{id_dc_nat}/{id_dr_nord}/{id_gov_tunis}/"
    And le "path" de "ZN-CENTRE" vaut "/{id_dc_nat}/{id_dr_nord}/{id_gov_tunis}/{id_zn_centre}/"
    When "admin-a@alpha.tn" modifie le "code" de "ZN-CENTRE" (non encore référencé) en "ZN-CENTRE-V2" via PATCH "/api/referentials/sectors/{id_zn_centre}"
    Then la réponse a le statut HTTP 200 et son "path" reste inchangé "/{id_dc_nat}/{id_dr_nord}/{id_gov_tunis}/{id_zn_centre}/" (UUID immuables)
    When "admin-a@alpha.tn" déplace "GOV-TUNIS" sous "DR-SUD" via PATCH "/api/referentials/sectors/{id_gov_tunis}" avec '{"parent_id": "{id_dr_sud}"}'
    Then la réponse a le statut HTTP 200
    And le "path" de "GOV-TUNIS" est recalculé atomiquement en "/{id_dr_sud}/{id_gov_tunis}/"
    And le "path" de son descendant "ZN-CENTRE-V2" est recalculé atomiquement en "/{id_dr_sud}/{id_gov_tunis}/{id_zn_centre}/"
    When "admin-a@alpha.tn" appelle GET "/api/referentials/sectors/tree"
    Then la réponse a le statut HTTP 200 et renvoie l'arborescence imbriquée à jour
    When "admin-a@alpha.tn" tente de rattacher "DR-SUD" comme enfant de "ZN-CENTRE-V2"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-SEC-002"
    Given un client actif est rattaché à "DR-NORD" via "secteur_zone_id"
    When "admin-a@alpha.tn" tente de modifier le "code" de "DR-NORD" en "DR-NORD-NEW"
    Then la réponse a le statut HTTP 409 Conflict avec le code erreur "ERR-SEC-CODE-IMMUTABLE"
    When "admin-a@alpha.tn" appelle PATCH "/api/referentials/sectors/{id_dr_nord}/status" avec '{"statut": "INACTIF"}'
    Then la réponse a le statut HTTP 200 avec "statut" égal à "INACTIF"
    And le secteur reste conservé en base et visible dans les filtres d'historique sans suppression physique
    And sur l'écran "/referentials/sectors" de "apps/erp-web", aucun filtre ni champ "Gouvernorat" n'est affiché ; seuls la recherche texte, le filtre dynamique "Type d'entité" (issu de "TYPE_ENTITE") et le filtre "Statut" sont proposés au-dessus du TreeView

  # --------------------------------------------------------------------------
  # 6. Catalogue Articles — TreeView unique + 3 panneaux détails séparés
  # --------------------------------------------------------------------------
  Scenario: Catalogue Articles en TreeView avec panneaux de détails distincts, cohérence et millimes
    Given une famille "FAM-SRV" (taux_tva_defaut 19.00, compte_produit "706100") et une sous-famille "SF-AUDIT" (remise_max_pct 15.00) existent dans "Tenant A"
    And une autre famille "FAM-MAT" existe dans "Tenant A"
    When "admin-a@alpha.tn" crée un article "SRV-001" dans "FAM-SRV" / "SF-AUDIT" avec prix_unitaire_ht "125.500", vat_code "TVA_19", fodec_applicable true et prix_verrouille_facture true
    Then la réponse a le statut HTTP 201 avec prix_unitaire_ht exact à 3 décimales "125.500"
    When "admin-a@alpha.tn" tente de créer un article avec famille_id "FAM-MAT" et sous_famille_id "SF-AUDIT"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-FAMILY-MISMATCH"
    When "admin-a@alpha.tn" ouvre l'écran "/referentials/catalog" dans "apps/erp-web"
    Then le TreeView affiche "FAM-SRV > SF-AUDIT > SRV-001"
    And la sélection de "FAM-SRV" affiche exclusivement le panneau "Détails Famille"
    And la sélection de "SF-AUDIT" affiche exclusivement le panneau "Détails Sous-Famille"
    And la sélection de "SRV-001" affiche exclusivement le panneau "Détails Article" avec prix formaté en 'dir="ltr"' et "tabular-nums"

  # --------------------------------------------------------------------------
  # 7. Catégories Clients & Clients — MF Tunisien, Suspension TVA & Statut Workflow
  # --------------------------------------------------------------------------
  Scenario: Création client avec MF tunisien, suspension TVA alignée @repo/fiscal-tn et protection statut recouvrement
    Given une catégorie client "CAT-PME" (niveau_risque "MOYENNEMENT_SOLVABLE", encours_defaut_tnd "50000.000") existe dans "Tenant A"
    When "admin-a@alpha.tn" crée un client "MORALE" avec matricule_fiscal "1234567/A/M/000", exonere_tva true, vat_suspension_cert_number "ATT-2026-0458", vat_suspension_valid_from "2026-01-01", vat_suspension_valid_until "2026-12-31"
    Then la réponse a le statut HTTP 201
    And "encours_autorise_tnd" hérite de "50000.000" et "encours_consomme_tnd" vaut "0.000" en lecture seule
    When "admin-a@alpha.tn" tente de créer un second client actif avec le même matricule_fiscal "1234567/A/M/000"
    Then la réponse a le statut HTTP 409 Conflict avec le code erreur "ERR-CLI-001"
    When "admin-a@alpha.tn" tente de créer un client "MORALE" avec matricule_fiscal invalide "ABC-123"
    Then la réponse a le statut HTTP 400 Bad Request
    When "admin-a@alpha.tn" tente de créer un client avec exonere_tva true et vat_suspension_valid_from "2026-12-31" > vat_suspension_valid_until "2026-01-01"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-CLI-VAT-SUSPENSION"
    Given un client "cli-bloqué" a le statut "BLOQUE_RECOUVREMENT" en base
    When "admin-a@alpha.tn" appelle PATCH "/api/referentials/customers/{cli-bloqué}/status" avec '{"statut": "ACTIF"}'
    Then la réponse a le statut HTTP 403 Forbidden avec le code erreur "ERR-CLI-STATUS-WORKFLOW-ONLY"

  # --------------------------------------------------------------------------
  # 8. Fiches Tarifs — Non-chevauchement des paliers, activation & résolution
  # --------------------------------------------------------------------------
  Scenario: Contrôle anti-chevauchement des paliers tarifaires, activation et résolution prioritaire
    Given un article "SRV-001" (prix standard "100.000") existe dans "Tenant A"
    When "admin-a@alpha.tn" crée une fiche tarif "TAR-2026-BAD" contenant deux lignes pour "SRV-001" avec paliers "[1.000..10.000]" et "[5.000..20.000]"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-TAR-001"
    When "admin-a@alpha.tn" crée une fiche tarif "TAR-2026-EMPTY" sans ligne et appelle POST "/api/referentials/price-lists/{id}/activate"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-TAR-EMPTY"
    When "admin-a@alpha.tn" crée et active une fiche "CLIENT" avec palier "[1.000..10.000]" à "85.000" TND et remise "5.00" %
    And appelle POST "/api/referentials/price-lists/resolve" pour ce client, "SRV-001" et quantité "3.000"
    Then la réponse retourne la fiche "CLIENT" (prioritaire sur catégorie et prix standard) avec "85.000" TND et "5.00" %

  # --------------------------------------------------------------------------
  # 9. Modalités de Paiement — Somme des tranches = 100 %
  # --------------------------------------------------------------------------
  Scenario: Validation exacte de la somme des tranches de paiement à 100 %
    When "admin-a@alpha.tn" crée une modalité "MOD-BAD" avec nb_echeances 2 et tranches '[{"pct": 40, "jours": 30}, {"pct": 50, "jours": 60}]'
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-MOD-001"
    When "admin-a@alpha.tn" crée une modalité "MOD-ECH3" avec nb_echeances 3 et tranches '[{"pct": 33.33, "jours": 30}, {"pct": 33.33, "jours": 60}, {"pct": 33.34, "jours": 90}]' et fin_de_mois true
    Then la réponse a le statut HTTP 201

  # --------------------------------------------------------------------------
  # 10. Motifs & Scénarios de Relance — Unicité de l'ordre d'escalade
  # --------------------------------------------------------------------------
  Scenario: Contrôle d'unicité de l'ordre d'escalade sur les actions de recouvrement automatiques
    When "admin-a@alpha.tn" crée "AREC-REL1" (categorie_usage "ACTION_RECOUVREMENT", mode_declenchement "AUTOMATIQUE", delai_apres_echeance_j 7, ordre_escalade 1)
    Then la réponse a le statut HTTP 201
    When "admin-a@alpha.tn" tente de créer "AREC-REL1-BIS" (categorie_usage "ACTION_RECOUVREMENT", mode_declenchement "AUTOMATIQUE", delai_apres_echeance_j 10, ordre_escalade 1)
    Then la réponse a le statut HTTP 409 Conflict avec le code erreur "ERR-MOT-001"

  # --------------------------------------------------------------------------
  # 11. Formules de Pénalité — Parseur AST sécurisé (zéro eval) & Simulateur
  # --------------------------------------------------------------------------
  Scenario: Validation AST sécurisée, rejet d'injection/division par zéro et simulation en millimes
    When "admin-a@alpha.tn" soumet une formule avec expression "MIN(MONTANT_HT * 0.001 * NB_JOURS_RETARD, MONTANT_HT * 0.05)"
    Then la réponse a le statut HTTP 201
    When "admin-a@alpha.tn" appelle POST "/api/referentials/penalty-formulas/simulate" avec montant_ht_tnd "10000.000", nb_jours_retard 12, jours_franchise 0
    Then la réponse a le statut HTTP 200 et retourne un montant exact de "120.000" TND
    When "admin-a@alpha.tn" tente d'enregistrer une formule contenant "process.exit(1)" ou une variable inconnue "MONTANT_SECRET * 2"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-PEN-001"
    When "admin-a@alpha.tn" simule une formule "MONTANT_HT / NB_JOURS_RETARD" avec nb_jours_retard 0
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-PEN-DIV-ZERO"

  # --------------------------------------------------------------------------
  # 12. Audit Asynchrone Kafka, RBAC & UI RTL Arabe / Isolation LTR
  # --------------------------------------------------------------------------
  Scenario: Contrôle RBAC serveur, traçabilité Kafka asynchrone et conformité RTL/LTR sur erp-web
    When "readonly-a@alpha.tn" appelle GET "/api/referentials/articles"
    Then la réponse a le statut HTTP 200
    When "readonly-a@alpha.tn" appelle POST "/api/referentials/articles"
    Then "api-gateway" renvoie immédiatement HTTP 403 Forbidden
    When "admin-a@alpha.tn" crée un article "SRV-AUDIT"
    Then "commercial-service" publie un événement "commercial.referential.created" conforme à "kafka-events.yaml" sur "commercial.events"
    And "audit-service" persiste une entrée unique dans "audit_logs" pour cet "event_id" (idempotence garantie en cas de redelivery)
    When "admin-a@alpha.tn" navigue directement vers "/referentials/vocabularies" dans "apps/erp-web"
    Then le menu parent "Paramétrage" s'ouvre automatiquement dans la sidebar et l'élément "Vocabulaires" est actif ("aria-current='page'")
    And pour un utilisateur sans aucune permission de référentiel ("referentials:read" ni aucune permission "*:manage" du module "REFERENTIALS"), le menu parent "Paramétrage" (AR : "الإعدادات") est totalement absent du DOM
    When "admin-a@alpha.tn" bascule "apps/erp-web" en langue "Arabe (ar)" sur l'écran "/referentials/customers"
    Then la balise "<html>" porte 'lang="ar"' et 'dir="rtl"'
    And le menu parent "Paramétrage" affiche le libellé "الإعدادات" avec un chevron et une indentation logique conformes au RTL
    And les codes clients, Matricules Fiscaux, RNE, montants en TND, emails et téléphones restent encapsulés en 'dir="ltr"' avec "tabular-nums"
```
