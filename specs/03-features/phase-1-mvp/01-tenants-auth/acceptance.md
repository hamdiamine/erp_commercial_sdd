# Critères d'Acceptation — 01 : Tenants, Authentification & RBAC

```gherkin
Feature: Socle Multi-Tenant, Authentification JWT/Refresh, RBAC temps réel et Audit asynchrone

  Background:
    Given deux sociétés actives existent en base auth_db :
      | tenant   | company_name | tax_id          |
      | Tenant A | Alpha SARL   | 1234567/A/M/000 |
      | Tenant B | Beta SA      | 7654321/B/M/000 |
    And chaque tenant dispose de ses rôles prédéfinis "ADMIN_TENANT", "COMMERCIAL", "FINANCIER", "READ_ONLY"
    And un utilisateur "admin-a@alpha.tn" possède le rôle "ADMIN_TENANT" dans "Tenant A"
    And un utilisateur "sales-a@alpha.tn" possède le rôle "COMMERCIAL" dans "Tenant A"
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
  # 5. Révocation temps réel RBAC via Kafka & Redis
  # --------------------------------------------------------------------------
  Scenario: Révocation immédiate d'une permission via auth.permissions.updated et purge Redis
    Given "sales-a@alpha.tn" dispose temporairement de la permission "tenant:settings"
    And "sales-a@alpha.tn" a déjà appelé GET "/api/tenants/current" avec succès (cache Redis "perms:{tenant_a}:{sales_a}" hydraté)
    When "admin-a@alpha.tn" appelle PUT "/api/roles/{role_commercial_id}/permissions" pour retirer "tenant:settings"
    Then la réponse a le statut HTTP 200
    And "auth-service" publie l'événement "auth.permissions.updated" sur "auth.events" incluant "sales-a@alpha.tn" dans "affected_user_ids"
    And "api-gateway" consomme l'événement et supprime immédiatement la clé Redis "perms:{tenant_a}:{sales_a}"
    When "sales-a@alpha.tn" appelle immédiatement PATCH "/api/tenants/current" avec son JWT toujours valide
    Then "api-gateway" renvoie immédiatement le statut HTTP 403 Forbidden

  # --------------------------------------------------------------------------
  # 6. Front ERP (apps/erp-web) — RBAC UX, RTL Arabe & Mode Sombre
  # --------------------------------------------------------------------------
  Scenario: Filtrage UX par permission, bascule RTL Arabe et Mode Sombre sur apps/erp-web
    Given "sales-a@alpha.tn" (sans permission "users:manage") se connecte via la page "/login"
    Then "apps/erp-web" charge "GET /api/auth/me" via TanStack React Query sans stocker les permissions dans "localStorage"
    And l'entrée de menu "Utilisateurs & Rôles" et le bouton de création d'utilisateur ne sont pas rendus dans le DOM
    When l'utilisateur bascule la langue sur "Arabe (ar)" dans la Topbar
    Then la balise "<html>" porte les attributs 'lang="ar"' et 'dir="rtl"'
    And les champs structurés (MF, RIB) restent encapsulés avec 'dir="ltr"' et "tabular-nums"
    When l'utilisateur active le thème "Sombre" dans la Topbar
    Then la balise "<html>" porte la classe "dark"
    And aucune couleur de surface en dur ne compromet la lisibilité
```
