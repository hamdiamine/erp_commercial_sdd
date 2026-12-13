# Règle 02 — Garde-fous d'Isolation Multi-Tenant

## Modèle de données
- Chaque table métier (dans tous les microservices concernés) doit posséder une colonne `tenant_id` obligatoire (`NOT NULL`) et indexée (index simple ou composite en tête de clé).

## Filtrage strict des requêtes
- Interdiction absolue d'exécuter une requête Prisma ou SQL sur une entité métier sans filtre explicite sur `tenant_id`.
- La valeur de `tenant_id` provient **exclusivement** du contexte authentifié propagé par `api-gateway` (`x-tenant-id`), ou de la résolution du header `Host` pour `apps/storefront` en V4.
- Interdiction formelle de faire confiance à un `tenant_id` transmis dans le corps (`body`) ou les paramètres d'URL (`query params`) d'une requête client.

## Validation obligatoire par les tests
- Chaque endpoint créé ou modifié doit être couvert par au moins **un test d'isolation cross-tenant** prouvant qu'un `Tenant A` authentifié ne peut ni lire, ni lister, ni modifier, ni supprimer une ressource appartenant à un `Tenant B` (retour `403` ou `404` selon le contrat, jamais de fuite de données).
