# Authentification, Sessions & Architecture RBAC

## 1. Authentification

- **Identifiants :** Connexion par email (ou identifiant unique) + mot de passe.
- **Hashage des mots de passe :** Algorithme **Argon2id** (recommandé) ou **bcrypt** (coût ≥ 12) géré exclusivement par `auth-service`. Aucun mot de passe en clair n'est jamais loggué ni inclus dans un événement Kafka.
- **Traçabilité :** Chaque succès ou échec de connexion publie un événement asynchrone sur `auth.events` (`auth.user.logged_in` / `auth.user.login_failed`).

---

## 2. JWT Minimaliste (Access Token)

- **Durée de vie courte :** 15 à 30 minutes (défaut : `15m`).
- **Interdiction absolue de stocker la liste des permissions dans le JWT :** Le payload JWT ne doit jamais contenir `permissions[]` afin d'éviter le dépassement de la limite de taille des headers HTTP (`8 Ko` par défaut sur Nginx et Node.js, provoquant des erreurs `400 Bad Request`).
- **Payload strict autorisé :**

```json
{
  "sub": "uuid-user-id",
  "tenant_id": "uuid-tenant-id",
  "roles": ["ADMIN_SOCIETE"],
  "jti": "uuid-token-id",
  "iat": 1734080000,
  "exp": 1734080900
}
```

---

## 3. Refresh Token & Détection de Vol

- **Transport sécurisé :** Stocké exclusivement dans un cookie HTTP avec les attributs `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth` (couvrant `/api/auth/refresh` et `/api/auth/logout`). Jamais accessible en JavaScript.
- **Rotation systématique :** Chaque appel à `POST /api/auth/refresh` invalide le Refresh Token consommé et émet un nouveau couple `(Access Token, Refresh Token)` rattaché à la même famille de session (`token_family_id`).
- **Détection de réutilisation :** Si un Refresh Token déjà consommé/révoqué est présenté à nouveau, `auth-service` révoque immédiatement **toute la famille de tokens** associée, force la reconnexion de l'utilisateur et émet un événement de sécurité.

---

## 4. Résolution RBAC côté Backend (`api-gateway` + Redis + Kafka)

```mermaid
sequenceDiagram
    participant Client as apps/erp-web
    participant GW as api-gateway
    participant Redis as Redis
    participant Auth as auth-service
    participant Kafka as Kafka (KRaft)
    participant Comm as commercial-service

    Client->>GW: Requête + Bearer JWT
    GW->>GW: Vérifie signature & exp JWT
    GW->>Redis: GET perms:{tenant_id}:{user_id}
    alt Cache Miss
        GW->>Auth: GET /internal/users/{user_id}/permissions
        Auth-->>GW: permissions[]
        GW->>Redis: SET perms:{tenant_id}:{user_id} (TTL 15m)
    end
    GW->>GW: Vérifie permission requise pour la route
    alt Non autorisé
        GW-->>Client: 403 Forbidden
    else Autorisé
        GW->>Comm: Proxy + x-tenant-id, x-user-id, x-correlation-id
        Comm-->>GW: Réponse métier
        GW-->>Client: Réponse métier
    end
    Note over Auth,GW: Invalidation temps réel
    Auth->>Kafka: Publish auth.permissions.updated
    Kafka->>GW: Consume auth.permissions.updated
    GW->>Redis: DEL perms:{tenant_id}:{user_id}
```

### Règles prescriptives Backend
1. `api-gateway` vérifie la signature cryptographique et l'expiration du JWT avant toute autre opération.
2. `api-gateway` lit les permissions effectives dans Redis sous la clé `perms:{tenant_id}:{user_id}` (TTL : **15 minutes**).
3. En cas de *cache miss*, `api-gateway` interroge `auth-service` en REST interne puis hydrate Redis.
4. **Invalidation temps réel :** Dès que `auth-service` modifie les rôles ou permissions d'un utilisateur (ou d'un rôle affecté à des utilisateurs), il publie `auth.permissions.updated` sur Kafka (`auth.events`). `api-gateway` consomme l'événement et supprime immédiatement les clés Redis concernées.
5. Après autorisation, `api-gateway` injecte les headers internes sécurisés (`x-tenant-id`, `x-user-id`, `x-correlation-id`) vers les microservices aval (`commercial-service`, `audit-service`, `auth-service`).

---

## 5. RBAC côté Frontend (`apps/erp-web` — React 19)

- **Endpoint dédié :** `GET /api/auth/me` retourne le profil utilisateur courant (`id`, `email`, `full_name`, `tenant_id`, `roles`) ainsi que le tableau complet `permissions[]` dans le corps JSON (jamais dans les headers ni dans le JWT).
- **Gestion d'état :** Chargé via **TanStack React Query** (`usePermissions()`) en mémoire uniquement. **Interdiction** de persister les permissions ou l'Access Token dans `localStorage` ou `sessionStorage`.
- **Filtrage UX :** L'affichage conditionnel des menus, onglets et boutons d'action utilise un composant déclaratif `<Can permission="invoice.validate">...</Can>`.
- **Source de vérité sécurité :** Le filtrage React est purement ergonomique (UX). L'application stricte des droits reste **exclusivement garantie côté serveur par `api-gateway`** (retour `403 Forbidden` si la permission est absente).
