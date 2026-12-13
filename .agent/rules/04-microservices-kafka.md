# Règle 04 — Microservices & Communication Asynchrone Kafka

## Database-per-Service
- Chaque microservice (`auth-service`, `commercial-service`, `audit-service`) possède son propre schéma PostgreSQL et son propre client Prisma généré localement.
- Interdiction absolue pour un microservice d'accéder directement (SQL, Prisma ou jointure) aux tables d'un autre microservice.

## Propagation du contexte via `api-gateway`
- `apps/api-gateway` est l'unique point d'entrée externe.
- Il valide le JWT, applique le rate-limiting et injecte les headers internes sécurisés (`x-tenant-id`, `x-user-id`, `x-correlation-id`) dans chaque requête transmise aux services aval.
- Les services aval rejettent toute requête métier dépourvue de ces headers internes.

## Contrats & Enveloppe Kafka (`@repo/events`)
- La communication asynchrone s'appuie sur **Apache Kafka (mode KRaft)**.
- Tout événement publié doit respecter le contrat défini dans `specs/04-contracts/kafka-events.yaml` et utiliser les schémas de `@repo/events`.
- Chaque événement inclut obligatoirement les champs d'enveloppe suivants :
  - `event_id` (UUID unique)
  - `event_type`
  - `timestamp` (ISO-8601 UTC)
  - `tenant_id`
  - `user_id`
  - `correlation_id`

## Audit découplé & Idempotence
- Les actions sensibles (authentification, modification RBAC, création/validation/avoir de facture, opérations critiques) publient un événement Kafka consommé de manière asynchrone par `audit-service`.
- Interdiction formelle d'appeler `audit-service` en HTTP synchrone depuis `commercial-service` ou `auth-service` dans le flux métier.
- **Idempotence obligatoire :** Tout consommateur Kafka doit dédupliquer les messages entrants à partir de `event_id` afin que le retraitement d'un événement reste sans effet de bord.
