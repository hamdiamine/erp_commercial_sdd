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
  # 6. Référentiel TVA (ref_tva) — Seed idempotent, CRUD & Intégrité
  # --------------------------------------------------------------------------
  Scenario: Seed idempotent des taux TVA tunisiens, unicité par tenant, isolation et désactivation logique
    Given le seed idempotent de "ref_tva" a été exécuté pour "Tenant A" et "Tenant B"
    Then "Tenant A" dispose exactement des taux standard "TVA-0" (0.00%), "TVA-7" (7.00%), "TVA-13" (13.00%) et "TVA-19" (19.00%)
    When le script de seed est exécuté une seconde fois pour "Tenant A"
    Then aucun doublon n'est créé dans "ref_tva"
    When "admin-a@alpha.tn" crée une TVA avec code "tva-5", taux "5.00" et libelle "TVA Réduite 5%"
    Then la réponse a le statut HTTP 201 avec code normalisé "TVA-5"
    When "admin-a@alpha.tn" tente de créer une seconde TVA avec code "TVA-5" dans "Tenant A"
    Then la réponse a le statut HTTP 409 Conflict avec le code erreur "ERR-TVA-001"
    When "admin-b@beta.tn" appelle GET "/api/referentials/vat-rates/{id_tva_5_tenant_a}"
    Then la réponse a le statut HTTP 404 Not Found
    When "admin-a@alpha.tn" appelle PATCH "/api/referentials/vat-rates/{id_tva_5_tenant_a}/status" avec '{"statut": "INACTIF"}'
    Then la réponse a le statut HTTP 200 avec "statut" égal à "INACTIF" et aucune suppression physique n'est effectuée

  # --------------------------------------------------------------------------
  # 7. Catalogue Articles — Vocabulaires NATURE_FAMILLE / TYPE_ARTICLE, TVA ref_tva & Indexation
  # --------------------------------------------------------------------------
  Scenario: Catalogue Articles en TreeView avec vocabulaires dynamiques, tva_defaut_id et type_entite_indexation_id
    Given le seed idempotent de "Tenant A" a pré-peuplé "NATURE_FAMILLE" (BIEN, SERVICE, LICENCE, FORFAIT), "TYPE_ARTICLE" (SERVICE, LICENCE, BIEN, ELEMENT_FACTURATION), "UNITE_MESURE" (JOUR, FORFAIT, UNITE) et "TYPE_ENTITE" (GOUVERNORAT, DIRECTION_REGIONALE)
    And une famille "FAM-SRV" (nature_id = "SERVICE", tva_defaut_id = "TVA-19", compte_produit "706100") et une sous-famille "SF-AUDIT" (remise_max_pct 15.00) existent dans "Tenant A"
    And une autre famille "FAM-MAT" existe dans "Tenant A"
    When "admin-a@alpha.tn" crée un article "SRV-001" dans "FAM-SRV" / "SF-AUDIT" avec type_article_id = "SERVICE", unite_id = "JOUR", type_entite_indexation_id = "DIRECTION_REGIONALE", soumis_fodec true et prix_verrouille_facture true
    Then la réponse a le statut HTTP 201 sans champ "prix_unitaire_ht" ni "taux_tva" sur la fiche article
    When "admin-a@alpha.tn" tente de créer une famille avec nature_id pointant vers un vocabulaire de type "MARQUE"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-FAM-INVALID-NATURE"
    When "admin-a@alpha.tn" tente de créer un article avec type_article_id pointant vers un vocabulaire de type "MARQUE"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-INVALID-TYPE"
    When "admin-a@alpha.tn" tente de créer un article avec type_entite_indexation_id pointant vers un vocabulaire de type "MARQUE"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-INVALID-INDEX-TYPE"
    When "admin-a@alpha.tn" tente de créer un article avec famille_id "FAM-MAT" et sous_famille_id "SF-AUDIT"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-FAMILY-MISMATCH"
    When "admin-a@alpha.tn" ouvre l'écran "/referentials/catalog" dans "apps/erp-web"
    Then le TreeView affiche "FAM-SRV > SF-AUDIT > SRV-001"
    And la sélection de "FAM-SRV" affiche exclusivement le panneau "Détails Famille" avec les sélecteurs dynamiques "Nature" (NATURE_FAMILLE) et "TVA par défaut" (ref_tva)
    And la sélection de "SF-AUDIT" affiche exclusivement le panneau "Détails Sous-Famille"
    And la sélection de "SRV-001" affiche exclusivement le panneau "Détails Article" avec "Type article" (TYPE_ARTICLE), "Marque" (MARQUE), "Modèle" (MODELE), "Unité" (UNITE_MESURE), "Niveau d'indexation tarifaire" (TYPE_ENTITE), la section "Caractéristiques techniques" et sans champ prix ni TVA

  # --------------------------------------------------------------------------
  # 7B. Cascade Hiérarchique TYPE_ARTICLE -> MARQUE -> MODELE & Profils de Caractéristiques
  # --------------------------------------------------------------------------
  Scenario: Seed idempotent (MARQUE, MODELE, TYPE_CARACTERISTIQUE) et cascade hiérarchique TYPE_ARTICLE -> MARQUE -> MODELE sur Article
    Given le seed idempotent de "Tenant A" a pré-peuplé les TypeVocabulaire "TYPE_ARTICLE", "MARQUE", "MODELE" et "TYPE_CARACTERISTIQUE"
    And dans "Tenant A", le type d'article "EQUIPEMENT_GPS" est lié comme parent de la marque "TELTONIKA" dans "ref_vocabulaire_hierarchie"
    And la marque "TELTONIKA" est liée comme parent du modèle "FMB920" dans "ref_vocabulaire_hierarchie"
    And une autre marque "QUECLINK" (non liée à "EQUIPEMENT_GPS") et un modèle "GV300" (lié à "QUECLINK") existent dans "Tenant A"
    When "admin-a@alpha.tn" crée un article "GPS-001" avec type_article_id = "EQUIPEMENT_GPS", marque_id = "TELTONIKA" et modele_id = "FMB920"
    Then la réponse a le statut HTTP 201 avec "marque_id" = "TELTONIKA" et "modele_id" = "FMB920"
    When "admin-a@alpha.tn" tente de créer un article avec type_article_id = "EQUIPEMENT_GPS" et marque_id = "QUECLINK"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-BRAND-HIERARCHY-MISMATCH"
    When "admin-a@alpha.tn" tente de créer un article avec type_article_id = "EQUIPEMENT_GPS", marque_id = null et modele_id = "FMB920"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-MODEL-REQUIRES-BRAND"
    When "admin-a@alpha.tn" tente de créer un article avec type_article_id = "EQUIPEMENT_GPS", marque_id = "TELTONIKA" et modele_id = "GV300"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-MODEL-HIERARCHY-MISMATCH"

  Scenario: Profils de caractéristiques — Unicité NULLS NOT DISTINCT, règles d'intégrité et validation des lignes
    Given les types de caractéristiques "FREQUENCE", "NORME_IP" et "COULEUR" existent dans "TYPE_CARACTERISTIQUE" pour "Tenant A"
    And un TypeVocabulaire "COULEURS_STD" existe pour "Tenant A"
    When "admin-a@alpha.tn" crée un profil via POST "/api/referentials/characteristic-profiles" avec type_article_id = "EQUIPEMENT_GPS", marque_id = null, modele_id = null, heriter_parent = true et une ligne ("FREQUENCE", saisie_libre = true, type_vocabulaire_id = null, obligatoire = true, unite_affichage = "MHz", ordre_affichage = 10)
    Then la réponse a le statut HTTP 201
    And "commercial-service" publie l'événement "commercial.referential.created" avec entity_type "CHARACTERISTIC_PROFILE" sur "commercial.events"
    When "admin-a@alpha.tn" tente de créer un second profil pour la même combinaison ("EQUIPEMENT_GPS", null, null)
    Then la réponse a le statut HTTP 409 Conflict avec le code erreur "ERR-CHAR-PROF-DUPLICATE" (unicité PostgreSQL NULLS NOT DISTINCT)
    When "admin-a@alpha.tn" tente de créer un profil avec type_article_id = "EQUIPEMENT_GPS", marque_id = null et modele_id = "FMB920"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-CHAR-PROF-MODEL-REQUIRES-BRAND"
    When "admin-a@alpha.tn" tente de créer un profil contenant une ligne avec saisie_libre = false et type_vocabulaire_id = null
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-CHAR-PROF-VOCAB-TYPE-REQUIRED"
    When "admin-a@alpha.tn" tente de créer un profil contenant une ligne avec saisie_libre = true et type_vocabulaire_id = "COULEURS_STD"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-CHAR-PROF-VOCAB-TYPE-FORBIDDEN"

  Scenario: Algorithme déterministe de résolution (/resolve) — héritage (true), remplacement (false) et repli sur parent
    Given pour "Tenant A", le profil Niveau 1 ("EQUIPEMENT_GPS", null, null, ACTIF) définit :
      | type_caracteristique | saisie_libre | type_vocabulaire | obligatoire | ordre_affichage | unite_affichage |
      | FREQUENCE            | true         | null             | true        | 10              | MHz             |
      | COULEUR              | false        | COULEURS_STD     | false       | 20              | null            |
    And le profil Niveau 2 ("EQUIPEMENT_GPS", "TELTONIKA", null, ACTIF, heriter_parent = true) définit :
      | type_caracteristique | saisie_libre | type_vocabulaire | obligatoire | ordre_affichage | unite_affichage |
      | COULEUR              | false        | COULEURS_STD     | true        | 5               | null            |
      | NORME_IP             | true         | null             | true        | 30              | null            |
    When "admin-a@alpha.tn" appelle GET "/api/referentials/characteristic-profiles/resolve?typeArticleId={id_gps}&marqueId={id_teltonika}"
    Then la réponse a le statut HTTP 200
    And les caractéristiques retournées sont ordonnées par "ordre_affichage ASC" : "COULEUR" (ordre 5, obligatoire true, source_level "MARQUE", avec la liste des valeurs actives de "COULEURS_STD"), "FREQUENCE" (ordre 10, obligatoire true, source_level "TYPE_ARTICLE"), "NORME_IP" (ordre 30, obligatoire true, source_level "MARQUE")
    When "admin-a@alpha.tn" appelle GET "/api/referentials/characteristic-profiles/resolve?typeArticleId={id_gps}&marqueId={id_teltonika}&modeleId={id_fmb920}" alors qu'aucun profil actif n'existe pour "FMB920"
    Then la réponse a le statut HTTP 200 et retourne exactement le résultat replié du Niveau 2 ("TELTONIKA")
    Given un profil Niveau 3 ("EQUIPEMENT_GPS", "TELTONIKA", "FMB920", ACTIF, heriter_parent = false) définit uniquement la ligne ("NORME_IP", saisie_libre = true, obligatoire = false, ordre_affichage = 1)
    When "admin-a@alpha.tn" appelle GET "/api/referentials/characteristic-profiles/resolve?typeArticleId={id_gps}&marqueId={id_teltonika}&modeleId={id_fmb920}"
    Then la réponse a le statut HTTP 200
    And la liste retournée contient exclusivement "NORME_IP" (source_level "MODELE") car "heriter_parent = false" remplace totalement les niveaux parents

  Scenario: Validation des valeurs de caractéristiques sur Article, isolation tenant_id et préservation UX
    Given le profil résolu pour ("EQUIPEMENT_GPS", "TELTONIKA", null) exige "FREQUENCE" (saisie_libre = true, obligatoire = true) et "COULEUR" (saisie_libre = false, type_vocabulaire = "COULEURS_STD", obligatoire = true)
    And les vocabulaires "NOIR" (type "COULEURS_STD", Tenant A), "BMW" (type "MARQUE", Tenant A) et "NOIR_B" (type "COULEURS_STD", Tenant B) existent
    When "admin-a@alpha.tn" tente de créer un article "GPS-BAD-1" ("EQUIPEMENT_GPS", "TELTONIKA") sans renseigner "FREQUENCE"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-CHAR-REQUIRED"
    When "admin-a@alpha.tn" tente de créer un article "GPS-BAD-2" avec "COULEUR" pointant vers "BMW" (mauvais TypeVocabulaire)
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-ART-CHAR-INVALID-VOCAB"
    When "admin-a@alpha.tn" tente de créer un article "GPS-BAD-3" avec "COULEUR" pointant vers "NOIR_B" (appartenant à "Tenant B")
    Then la réponse a le statut HTTP 404 Not Found sans fuite d'existence inter-tenants
    When "admin-a@alpha.tn" crée un article "GPS-OK-1" avec "FREQUENCE" (valeur_texte "900", valeur_vocabulaire_id "NOIR") et "COULEUR" (valeur_vocabulaire_id "NOIR")
    Then la réponse a le statut HTTP 201
    And pour "FREQUENCE" (saisie_libre = true), "valeur_texte" vaut "900" et "valeur_vocabulaire_id" est forcé à null
    And pour "COULEUR" (saisie_libre = false), "valeur_vocabulaire_id" vaut l'id de "NOIR" et "valeur_texte" est forcé à null
    When "admin-b@beta.tn" appelle GET "/api/referentials/characteristic-profiles" ou GET "/api/referentials/characteristic-profiles/resolve?typeArticleId={id_gps_tenant_a}"
    Then "Tenant B" ne voit aucun profil de "Tenant A" et toute référence cross-tenant retourne HTTP 404
    And sur l'écran "/referentials/catalog" de "apps/erp-web", les caractéristiques obligatoires affichent l'astérisque rouge via "<Label required />" (avec aria-required="true" et légende "* Champs obligatoires" / "* حقول إلزامية"), et le changement de "Marque" ou "Modèle" préserve automatiquement les valeurs déjà saisies pour tout "type_caracteristique_id" toujours présent dans le nouveau profil résolu

  # --------------------------------------------------------------------------
  # 8. Tarification Historisée par Périodes (ref_tarification & ref_tarification_periode)
  # --------------------------------------------------------------------------
  Scenario: Validation d'indexation entité, unicité de la période ouverte, clôture atomique à J-1 et immuabilité de l'historique
    Given un article "SRV-001" avec type_entite_indexation_id = "DIRECTION_REGIONALE" existe dans "Tenant A"
    And les secteurs "DR-TUN" (type_entite_id = "DIRECTION_REGIONALE") et "GOV-TUN" (type_entite_id = "GOUVERNORAT") existent dans "Tenant A"
    And la TVA "TVA-19" (19.00%) et la TVA "TVA-13" (13.00%) existent dans "Tenant A"
    When "admin-a@alpha.tn" tente de créer une tarification pour "SRV-001" avec secteur_zone_id = "GOV-TUN"
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-TAR-INDEX-ENTITY-MISMATCH"
    When "admin-a@alpha.tn" crée une tarification pour "SRV-001" avec secteur_zone_id = "DR-TUN", categorie_client_id = null et période initiale (date_debut "2026-01-01", prix_unitaire_ht "450.000", tva_id = "TVA-19")
    Then la réponse a le statut HTTP 201
    And la période initiale "P1" est créée avec date_debut "2026-01-01", date_fin null et prix_unitaire_ht "450.000"
    When "admin-a@alpha.tn" tente de créer une seconde tarification pour la même combinaison ("SRV-001", "DR-TUN", null)
    Then la réponse a le statut HTTP 409 Conflict avec le code erreur "ERR-TAR-DUPLICATE"
    When "admin-a@alpha.tn" tente d'ouvrir une nouvelle période via POST "/api/referentials/pricing/{id_tarif}/periods" avec date_debut "2026-01-01" (ou "2025-12-15")
    Then la réponse a le statut HTTP 400 Bad Request avec le code erreur "ERR-TAR-DATE-INVALID"
    And la période "P1" reste ouverte avec date_fin null
    When "admin-a@alpha.tn" ouvre une nouvelle période via POST "/api/referentials/pricing/{id_tarif}/periods" avec date_debut "2026-07-01", prix_unitaire_ht "480.500", tva_id = "TVA-13"
    Then la réponse a le statut HTTP 201
    And dans la même transaction atomique, la période précédente "P1" est clôturée avec date_fin "2026-06-30" (J-1)
    And la nouvelle période "P2" est créée avec date_debut "2026-07-01", date_fin null et prix_unitaire_ht "480.500"
    And il existe exactement une seule période ouverte (date_fin IS NULL) pour cette tarification
    And "commercial-service" publie l'événement "commercial.referential.pricing_period_opened" sur "commercial.events"
    When "admin-a@alpha.tn" consulte GET "/api/referentials/pricing/{id_tarif}/periods"
    Then la réponse retourne "P2" (ouverte) et "P1" (clôturée du "2026-01-01" au "2026-06-30") en lecture seule
    And aucune route de modification ou suppression rétroactive n'est autorisée sur la période clôturée "P1" (rejet "ERR-TAR-PERIOD-CLOSED" ou HTTP 404/405)
    And sur l'écran "/referentials/pricing" de "apps/erp-web", le sélecteur d'entité ne propose que les secteurs de type "DIRECTION_REGIONALE", la période ouverte "P2" et l'historique clos "P1" sont affichés en 'dir="ltr"' + "tabular-nums", et le formulaire "Ouvrir une nouvelle période tarifaire" indique explicitement la date de clôture automatique (J-1) de la période en cours

  Scenario: Filtrage contextuel des articles éligibles à la création d'une tarification (portée globale, catégorie client, entité, articles inactifs et isolation tenant_id)
    Given dans "Tenant A", les articles suivants existent :
      | code        | designation_fr       | statut   |
      | ART-GLOB    | Article Global       | ACTIF    |
      | ART-CAT     | Article Catégorie    | ACTIF    |
      | ART-LIBRE   | Article Sans Tarif   | ACTIF    |
      | ART-INACTIF | Article Désactivé    | INACTIF  |
      | ART-OBS     | Article Obsolète     | OBSOLETE |
    And une catégorie client "GROSSISTE" (id "{id_cat_grossiste}") et une catégorie "DETAIL" (id "{id_cat_detail}") existent dans "Tenant A"
    And une tarification globale (secteur_zone_id = null, categorie_client_id = null) existe déjà pour "ART-GLOB" dans "Tenant A"
    And une tarification spécifique (secteur_zone_id = null, categorie_client_id = "{id_cat_grossiste}") existe déjà pour "ART-CAT" dans "Tenant A" (sans tarif global)
    And dans "Tenant B", un article actif "ART-B-1" et une tarification globale pour "ART-B-1" existent
    When "admin-a@alpha.tn" appelle GET "/api/referentials/pricing/available-articles" (portée globale par défaut : categorieClientId et entiteIndexationId absents)
    Then la réponse a le statut HTTP 200
    And la liste exclut "ART-GLOB" (déjà tarifé en global)
    And la liste conserve "ART-CAT" (n'a qu'un tarif spécifique à "GROSSISTE", pas de tarif global) et "ART-LIBRE"
    And la liste exclut "ART-INACTIF" et "ART-OBS" (statut différent de "ACTIF")
    And la liste ne contient aucun article de "Tenant B" ("ART-B-1" absent)
    When "admin-a@alpha.tn" appelle GET "/api/referentials/pricing/available-articles?categorieClientId={id_cat_grossiste}"
    Then la réponse a le statut HTTP 200
    And "ART-GLOB" réapparaît comme éligible pour la combinaison (entite = null, categorie = "GROSSISTE") bien qu'il possède déjà un tarif global
    And "ART-LIBRE" est présent
    And "ART-CAT" est exclu car il possède déjà un tarif pour (entite = null, categorie = "GROSSISTE")
    And "ART-INACTIF" et "ART-OBS" restent exclus
    When "admin-a@alpha.tn" appelle GET "/api/referentials/pricing/available-articles?categorieClientId={id_cat_grossiste}&q=GLOB"
    Then la réponse a le statut HTTP 200 et retourne uniquement "ART-GLOB"
    When "admin-b@beta.tn" appelle GET "/api/referentials/pricing/available-articles"
    Then la réponse a le statut HTTP 200, exclut "ART-B-1" (déjà tarifé en global dans "Tenant B") et ne retourne aucun article de "Tenant A"
    And sur le formulaire "Nouvelle Tarification" de l'écran "/referentials/pricing" dans "apps/erp-web" :
      | comportement | attendu |
      | Ouverture initiale (portée globale) | Appelle GET "/api/referentials/pricing/available-articles" et masque "ART-GLOB" ainsi que les articles inactifs |
      | Changement de Catégorie Client vers "GROSSISTE" | Rafraîchit dynamiquement la liste ; "ART-GLOB" redevient sélectionnable et "ART-CAT" est exclu |
      | Article déjà sélectionné devenu inéligible après changement d'axe | Affiche un avertissement inline clair (ou réinitialise la sélection avec message explicite) avant soumission |
      | Aucun article actif éligible pour la combinaison choisie | Affiche l'état vide explicite FR/AR ("Tous les articles actifs disposent déjà d'une tarification pour cette combinaison") |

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
    When "admin-a@alpha.tn" bascule "apps/erp-web" en langue "Arabe (ar)" sur l'écran "/referentials/clients"
    Then la balise "<html>" porte 'lang="ar"' et 'dir="rtl"'
    And le menu parent "Paramétrage" affiche le libellé "الإعدادات" avec un chevron et une indentation logique conformes au RTL
    And les codes clients, Matricules Fiscaux, RNE, montants en TND, emails et téléphones restent encapsulés en 'dir="ltr"' avec "tabular-nums"

  # --------------------------------------------------------------------------
  # 13. Séparation CRUD Client vs Cockpit Client 360°, Pont Bidirectionnel & Dégradation RBAC
  # --------------------------------------------------------------------------
  Scenario: Séparation stricte Paramétrage -> Clients (CRUD) vs Ventes -> Fiche Client 360°, pont bidirectionnel et dégradation RBAC
    Given un client actif "CL-360-1" (id "{id_cli_360}") existe dans "Tenant A"
    And "sales-readonly@alpha.tn" possède uniquement les permissions "menu:sales", "referentials:read" et "sales:read" (sans "customers:manage" ni "treasury:read")
    And "manager-a@alpha.tn" possède "menu:sales", "referentials:read", "customers:manage", "sales:read" et "treasury:read"
    When "sales-readonly@alpha.tn" ouvre la sidebar de "apps/erp-web"
    Then l'entrée "Fiche Client 360°" ("/clients") apparaît sous le menu "Ventes"
    And l'entrée "Clients" ("/referentials/clients") apparaît sous le menu "Paramétrage"
    When "sales-readonly@alpha.tn" clique sur un lien "DocumentReferenceLink" de type "CLIENT" depuis une facture ou un devis
    Then la navigation ouvre directement "/clients/{id_cli_360}"
    And l'onglet "Infos & Coordonnées" affiche la fiche client strictement en lecture seule sans aucun formulaire d'édition embarqué
    And aucun bouton "Modifier la fiche" n'est rendu dans l'en-tête 360° ni dans l'onglet "Infos & Coordonnées"
    And les KPIs et onglets Trésorerie ("Portefeuille en cours", "Certificats RS en attente", onglet "Trésorerie & Portefeuille") sont masqués proprement sans erreur HTTP 403
    And GET "/api/clients/{id_cli_360}/dashboard" retourne HTTP 200 avec "permissionsScope.sales = true", "permissionsScope.treasury = false" et "kpis.portefeuilleEnCoursTnd = null"
    When "manager-a@alpha.tn" ouvre "/clients/{id_cli_360}"
    Then l'en-tête 360° affiche le sélecteur rapide de client et le bouton "Modifier la fiche" pointant vers "/referentials/clients/{id_cli_360}/edit?from=360"
    When "manager-a@alpha.tn" clique sur "Modifier la fiche", modifie le téléphone sur "/referentials/clients/{id_cli_360}/edit?from=360" et enregistre
    Then l'application redirige automatiquement vers "/clients/{id_cli_360}"
    And l'écran "/referentials/clients/{id_cli_360}/edit" propose également un bouton "Ouvrir la Vue 360°" pointant vers "/clients/{id_cli_360}"
    And l'onglet principal "Bordereaux" est absent du Cockpit Client 360° (accès contextuel uniquement via "DocumentReferenceLink" de type "REMITTANCE" sur les pièces du portefeuille)

  # --------------------------------------------------------------------------
  # 14. Invariant Créance Ouverte & Séparation Portefeuille (SUIVI_PIECE vs REOUVERTURE_FACTURE)
  # --------------------------------------------------------------------------
  Scenario: Invariant unique de créance ouverte (anti-double comptage) et distinction stricte du Portefeuille en cours
    Given un client "CL-INV-1" dans "Tenant A" dispose :
      | élément                                                       | statut          | montant_tnd | impact_attendu                   |
      | Facture FAC-1 (non réglée)                                    | VALIDEE         | 1000.000    | com_facture.reliquat_tnd 1000.000 |
      | Chèque CHQ-1 (en portefeuille, lettré sur FAC-2 de 500.000)   | EN_PORTEFEUILLE | 500.000     | portefeuilleEnCoursTnd 500.000   |
      | Chèque CHQ-2 rejeté en mode SUIVI_PIECE (FAC-3 soldée 300.000)| IMPAYE          | 300.000     | reliquat_impaye_tnd 300.000      |
    When "admin-a@alpha.tn" appelle GET "/api/clients/{id_cl_inv_1}/dashboard"
    Then la réponse a le statut HTTP 200
    And "kpis.creanceOuverteTnd" vaut exactement "1300.000" (1000.000 facture ouverte + 300.000 impayé SUIVI_PIECE, sans double comptage de FAC-3)
    And "kpis.dontImpayesTnd" vaut "300.000"
    And "kpis.portefeuilleEnCoursTnd" vaut "500.000" avec "kpis.nbPiecesPortefeuille = 1" et n'est pas additionné à "creanceOuverteTnd"
    And "profil.statutRisque" vaut "IMPAYES_ACTIFS"
    Given un second client "CL-INV-2" dont un chèque de "400.000" TND sur FAC-4 a été rejeté en mode "REOUVERTURE_FACTURE" (FAC-4 réouverte à 400.000, reliquat_impaye_tnd = 0.000)
    When "admin-a@alpha.tn" appelle GET "/api/clients/{id_cl_inv_2}/dashboard"
    Then "kpis.creanceOuverteTnd" vaut exactement "400.000" (sans double comptage entre FAC-4 et le règlement rejeté)

  # --------------------------------------------------------------------------
  # 15. Réconciliation Exacte Balance Âgée === Créance Ouverte === Solde Final Relevé
  # --------------------------------------------------------------------------
  Scenario: Réconciliation algébrique exacte entre Balance Âgée 5 tranches, Dashboard et Relevé de compte
    Given un client "CL-REC-1" dans "Tenant A" possède des factures ouvertes réparties sur plusieurs échéances (non échue, 15j, 45j, 75j, 120j), un avoir partiel validé, un règlement partiel et un impayé SUIVI_PIECE partiellement régularisé
    When "admin-a@alpha.tn" appelle GET "/api/clients/{id_cl_rec_1}/dashboard" et GET "/api/clients/{id_cl_rec_1}/statement"
    Then la somme exacte en millimes de "balanceAgee.nonEchuTnd + j0_30Tnd + j31_60Tnd + j61_90Tnd + plus90Tnd" égale strictement "balanceAgee.totalTnd" et "kpis.creanceOuverteTnd"
    And "kpis.echuEnRetardTnd" égale strictement "j0_30Tnd + j31_60Tnd + j61_90Tnd + plus90Tnd"
    And "statement.soldeFinalTnd" égale strictement "statement.creanceOuverteActuelleTnd" et "kpis.creanceOuverteTnd"
    And "statement.isReconciled" vaut true
    When "admin-a@alpha.tn" appelle GET "/api/clients/{id_cl_rec_1}/statement?dateFrom=2026-06-01"
    Then "statement.soldeInitialTnd" cumule exactement les mouvements antérieurs au "2026-06-01" et "statement.soldeFinalTnd" reste égal à "kpis.creanceOuverteTnd"

  # --------------------------------------------------------------------------
  # 16. Export PDF du Relevé de Compte (FR / AR) — Source Unique de Vérité
  # --------------------------------------------------------------------------
  Scenario: Export PDF du relevé de compte conforme à l'écran en FR et en AR avec montant en lettres et pointage trésorerie
    Given le client "CL-INV-1" dispose de mouvements, d'une pièce en portefeuille (500.000 TND) et d'un certificat RS en attente
    When "admin-a@alpha.tn" appelle GET "/api/clients/{id_cl_inv_1}/statement/pdf?lang=fr"
    Then la réponse a le statut HTTP 200 avec Content-Type "application/pdf" et Content-Disposition contenant "releve-compte-CL-INV-1-"
    And le PDF débute par "%PDF-" et inclut les mouvements identiques à GET "/statement", le montant final en toutes lettres via "@repo/fiscal-tn", l'encadré informatif "POINTAGE & TRESORERIE", la mention "S.E.O." et la pagination "Page X / Y"
    When "admin-a@alpha.tn" appelle GET "/api/clients/{id_cl_inv_1}/statement/pdf?lang=ar"
    Then la réponse a le statut HTTP 200 avec Content-Type "application/pdf" et génère le relevé bilingue arabe avec montant en toutes lettres en arabe

  # --------------------------------------------------------------------------
  # 17. Analytics Client 360° — CA Net N vs N-1, Top Articles nets d'avoirs & DSO Réel
  # --------------------------------------------------------------------------
  Scenario: Calcul analytique du CA Net 12 mois, Top Articles nets d'avoirs, DSO réel pondéré et cas 0 facture réglée
    Given un client "CL-ANA-1" dans "Tenant A" dispose d'une modalité de paiement à 30 jours, de factures validées et d'un avoir partiel validé sur l'article "SRV-001", ainsi que de 2 factures soldées payées respectivement à 20 jours (1000.000 TND) et 50 jours (3000.000 TND)
    When "admin-a@alpha.tn" appelle GET "/api/clients/{id_cl_ana_1}/analytics?period=12m&topLimit=10"
    Then la réponse a le statut HTTP 200
    And "evolutionCaMensuel" contient 12 points mensuels avec "caNetNTnd" (factures HT - avoirs HT) et "caNetN1Tnd"
    And "topArticles" reflète la quantité nette et le CA net HT/TTC de "SRV-001" après déduction de l'avoir, avec "partCaPourcent" et "derniereDateAchat"
    And "comportementPaiement.nbFacturesAnalysees" vaut 2
    And "comportementPaiement.dsoReelJours" vaut "42.5" ((20 * 1000 + 50 * 3000) / 4000)
    And "comportementPaiement.delaiContractuelJours" vaut 30 et "ecartDsoJours" vaut "12.5"
    And "comportementPaiement.tauxPaiementATempsPourcent" vaut "50" et "retardMoyenJours" vaut "20"
    Given un client "CL-NEW-0" sans aucune facture soldée dans "Tenant A"
    When "admin-a@alpha.tn" appelle GET "/api/clients/{id_cl_new_0}/analytics?period=12m"
    Then "comportementPaiement.nbFacturesAnalysees" vaut 0
    And "dsoReelJours", "ecartDsoJours", "tauxPaiementATempsPourcent" et "retardMoyenJours" valent tous null

  # --------------------------------------------------------------------------
  # 18. Isolation Multi-Tenant Stricte sur les 4 Endpoints Client 360°
  # --------------------------------------------------------------------------
  Scenario: Isolation stricte tenant_id sur /dashboard, /statement, /statement/pdf et /analytics
    Given un client "cli-b-360" appartient exclusivement à "Tenant B"
    When "admin-a@alpha.tn" appelle successivement :
      | method | path                                          |
      | GET    | /api/clients/cli-b-360/dashboard              |
      | GET    | /api/clients/cli-b-360/statement              |
      | GET    | /api/clients/cli-b-360/statement/pdf?lang=fr  |
      | GET    | /api/clients/cli-b-360/analytics?period=12m   |
    Then chaque requête retourne HTTP 404 Not Found sans aucune fuite d'existence ni de données financières de "Tenant B"
```
