# Règle 00 — Workflow Spec-Driven Development (SDD)

## Prérequis obligatoires avant tout code
- **Spécifications validées :** Interdiction absolue d'implémenter une fonctionnalité sans les fichiers `spec.md` et `acceptance.md` validés dans `specs/03-features/<phase>/<feature>/`.
- **Règles métier :** Consulter systématiquement les règles applicables dans `specs/02-domain-rules/` avant toute conception.
- **Zéro règle inventée :** En cas d'ambiguïté métier ou technique, stopper immédiatement, signaler le point bloquant et proposer une mise à jour de la spécification **avant** toute modification de code.

## Planification & Validation
- Produire un plan d'implémentation détaillé couvrant obligatoirement :
  - Microservices impactés (`api-gateway`, `auth-service`, `commercial-service`, `audit-service`)
  - Schémas et migrations Prisma par service
  - Contrats API (`specs/04-contracts/`) et événements Kafka (`@repo/events`)
  - Modifications UI (`apps/erp-web` et/ou `apps/storefront`)
  - Plan de tests (unitaires, intégration, cross-tenant, acceptation)
- Attendre une **validation explicite** avant d'écrire la moindre ligne de code applicatif.

## Exigences de tests
- Toute implémentation doit inclure ses tests unitaires, d'intégration et d'acceptation alignés sur `specs/04-contracts/` et `acceptance.md`.
- Une tâche n'est clôturée qu'après passage complet de `pnpm test`, `pnpm typecheck` et `pnpm lint`.
