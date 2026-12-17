# Critères d'Acceptation — 01 : Tenants, Authentification & RBAC

```gherkin
Feature: Socle Multi-Tenant, Authentification JWT/Refresh, RBAC temps réel et Audit asynchrone

  Background:
    Given deux sociétés actives existent en base auth_db :
      | tenant   | company_name | tax_id          |
      | Tenant A | Alpha SARL   | 1234567/A/M/000 |
      | Tenant B | Beta SA      | 7654321/B/M/000 |
    And chaque tenant dispose uniquement de son rôle système Admin initial ("Administrateur", is_system = true) et du catalogue global de permissions (MENU et ACTION)
    And un utilisateur "admin-a@alpha.tn" possède le rôle système Admin dans "Tenant A"
    And un utilisateur "user-a@alpha.tn" existe dans "Tenant A"
    And un utilisateur "user-b@beta.tn" existe dans "Tenant B"

  # --------------------------------------------------------------------------
  # 1. Login réussi & JWT minimaliste
  # --------------------------------------------------------------------------
  Scenario: Login réussi avec JWT minimaliste et Refresh Token HttpOnly
    When je soumets POST "/api/auth/login" avec email "admin-a@alpha.tn" et un mot de passe valide
    Then la réponse a le statut HTTP 200
    And le corps JSON contient un "access_token" JWT valide
    And la taille encodée du "access_token" est strictement inférieure à 500 octets
    And le payload décodé du JWT contient uniquement les claims "sub", "tenant_id", "roles", "jti", "iat", "exp"
    And le payload décodé du JWT ne contient pas le champ "permissions"
    And l'en-tête "Set-Cookie" pose un cookie de refresh token avec les attributs "HttpOnly", "Secure" et "SameSite=Strict"
    And un événement "auth.user.logged_in" conforme à "kafka-events.yaml" est publié sur "auth.events"
    And "audit-service" persiste une entrée d'audit unique pour cet "event_id"

  # --------------------------------------------------------------------------
  # 2. Login échoué & Audit de sécurité
  # --------------------------------------------------------------------------
  Scenario: Login échoué avec identifiants invalides et traçabilité audit
    When je soumets POST "/api/auth/login" avec email "admin-a@alpha.tn" et un mot de passe incorrect
    Then la réponse a le statut HTTP 401
    And le corps JSON renvoie un code d'erreur générique sans indiquer si l'email existe
    And aucun cookie de refresh token n'est posé
    And un événement "auth.user.login_failed" avec reason "INVALID_CREDENTIALS" est publié sur "auth.events"
    And le payload Kafka ne contient jamais le mot de passe soumis
    And "audit-service" enregistre cet échec de connexion dans "audit_logs"

  # --------------------------------------------------------------------------
  # 3. Rotation du Refresh Token & détection de réutilisation (vol)
  # --------------------------------------------------------------------------
  Scenario: Rotation du Refresh Token et révocation de famille en cas de réutilisation
    Given "admin-a@alpha.tn" s'est connecté et a reçu un cookie Refresh Token "RT1" appartenant à la famille "F1"
    When j'appelle POST "/api/auth/refresh" avec le cookie "RT1"
    Then la réponse a le statut HTTP 200
    And je reçois un nouvel "access_token" et un nouveau cookie Refresh Token "RT2" dans la famille "F1"
    And "RT1" est marqué révoqué en base "auth_db"
    When un attaquant réutilise l'ancien cookie "RT1" sur POST "/api/auth/refresh"
    Then la réponse a le statut HTTP 401
    And tous les refresh tokens de la famille "F1" (y compris "RT2") sont immédiatement révoqués
    When l'utilisateur légitime tente ensuite POST "/api/auth/refresh" avec "RT2"
    Then la réponse a le statut HTTP 401

  # --------------------------------------------------------------------------
  # 4. Isolation Cross-Tenant (Tenant A vs Tenant B)
  # --------------------------------------------------------------------------
  Scenario: Un ADMIN_TENANT du Tenant A ne peut ni lire ni modifier un utilisateur du Tenant B
    Given "admin-a@alpha.tn" est authentifié avec un JWT valide pour "Tenant A"
    When j'appelle GET "/api/users"
    Then la réponse a le statut HTTP 200
    And la liste retournée ne contient aucun utilisateur appartenant à "Tenant B"
    When j'appelle PATCH "/api/users/{id_user_b}" avec le corps '{"is_active": false}'
    Then la réponse a le statut HTTP 404 ou 403
    And l'utilisateur "user-b@beta.tn" reste actif et inchangé dans "auth_db"
    When j'appelle PUT "/api/users/{id_user_b}/roles" avec un corps contenant le "tenant_id" de "Tenant B"
    Then la réponse a le statut HTTP 404 ou 403
    And les rôles de "user-b@beta.tn" restent inchangés

  # --------------------------------------------------------------------------
  # 5. Création d'un rôle personnalisé dynamique & filtrage Front / API
  # --------------------------------------------------------------------------
  Scenario: Création d'un rôle personnalisé "Facturation uniquement", affectation et contrôle Front + API
    Given "admin-a@alpha.tn" est authentifié avec la permission "roles:manage" dans "Tenant A"
    When "admin-a@alpha.tn" appelle POST "/api/roles" avec name "Facturation uniquement" et permissions ["menu:sales", "invoice:create"]
    Then la réponse a le statut HTTP 201 avec "is_system" égal à false
    When "admin-a@alpha.tn" assigne le rôle "Facturation uniquement" à "user-a@alpha.tn" via PUT "/api/users/{id_user_a}/roles"
    And "user-a@alpha.tn" se connecte sur "apps/erp-web"
    Then GET "/api/auth/me" retourne exactement les permissions ["menu:sales", "invoice:create"]
    And dans le Front ERP, seuls le menu Ventes et le bouton de création de facture sont rendus (le menu parent "Sécurité" ainsi que ses sous-éléments Paramètres Société, Utilisateurs et Rôles & Permissions sont absents du DOM)
    When "user-a@alpha.tn" tente un appel direct PATCH "/api/tenants/current" ou GET "/api/users"
    Then "api-gateway" bloque la requête avec le statut HTTP 403 Forbidden

  # --------------------------------------------------------------------------
  # 6. Protection contre la suppression d'un rôle système ou encore assigné
  # --------------------------------------------------------------------------
  Scenario: Refus de suppression d'un rôle système ou d'un rôle encore attribué à un utilisateur
    Given "admin-a@alpha.tn" est authentifié avec la permission "roles:manage" dans "Tenant A"
    And un rôle personnalisé "Facturation uniquement" est attribué à "user-a@alpha.tn"
    When "admin-a@alpha.tn" appelle DELETE "/api/roles/{id_role_system_admin}"
    Then la réponse a le statut HTTP 403 Forbidden
    And le rôle système reste intact en base "auth_db"
    When "admin-a@alpha.tn" appelle DELETE "/api/roles/{id_role_facturation}"
    Then la réponse a le statut HTTP 409 Conflict
    And le rôle "Facturation uniquement" reste intact en base "auth_db"

  # --------------------------------------------------------------------------
  # 7. Révocation temps réel RBAC sur un rôle personnalisé via Kafka & Redis
  # --------------------------------------------------------------------------
  Scenario: Modification d'un rôle personnalisé invalide immédiatement le cache Redis des utilisateurs via Kafka
    Given "user-a@alpha.tn" est rattaché au rôle personnalisé "Facturation uniquement" disposant de "tenant:settings"
    And "user-a@alpha.tn" a déjà appelé GET "/api/tenants/current" avec succès (cache Redis "perms:{tenant_a}:{user_a}" hydraté)
    When "admin-a@alpha.tn" appelle PUT "/api/roles/{id_role_facturation}/permissions" pour retirer "tenant:settings"
    Then la réponse a le statut HTTP 200
    And "auth-service" publie l'événement "auth.permissions.updated" sur "auth.events" incluant "user-a@alpha.tn" dans "affected_user_ids"
    And "api-gateway" consomme l'événement et supprime immédiatement la clé Redis "perms:{tenant_a}:{user_a}"
    When "user-a@alpha.tn" appelle immédiatement PATCH "/api/tenants/current" avec son JWT toujours valide
    Then "api-gateway" renvoie immédiatement le statut HTTP 403 Forbidden

  # --------------------------------------------------------------------------
  # 8. Front ERP (apps/erp-web) — RTL Arabe & Mode Sombre
  # --------------------------------------------------------------------------
  Scenario: Filtrage UX par permission, bascule RTL Arabe et Mode Sombre sur apps/erp-web
    Given "user-a@alpha.tn" (sans permission "users:manage") se connecte via la page "/login"
    Then "apps/erp-web" charge "GET /api/auth/me" via TanStack React Query sans stocker les permissions dans "localStorage"
    And l'entrée de menu "Utilisateurs" et le bouton de création d'utilisateur ne sont pas rendus dans le DOM
    And si l'utilisateur ne dispose d'aucune permission de sécurité ("tenant:settings", "fiscal_years:manage", "users:manage", "roles:manage"), le menu parent "Sécurité" (AR : "الأمان") est totalement absent du DOM
    When un utilisateur autorisé ("admin-a@alpha.tn") navigue directement vers l'URL "/settings/users"
    Then le menu parent "Sécurité" s'ouvre automatiquement dans la sidebar et l'élément "Utilisateurs" est actif ("aria-current='page'")
    When l'utilisateur bascule la langue sur "Arabe (ar)" dans la Topbar
    Then la balise "<html>" porte les attributs 'lang="ar"' et 'dir="rtl"'
    And le menu parent "Sécurité" affiche le libellé "الأمان" avec un chevron et une indentation logique conformes au RTL
    And les champs structurés (MF, RIB) restent encapsulés avec 'dir="ltr"' et "tabular-nums"
    When l'utilisateur active le thème "Sombre" dans la Topbar
    Then la balise "<html>" porte la classe "dark"
    And aucune couleur de surface en dur ne compromet la lisibilité
```
