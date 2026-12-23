---
trigger: always_on
description: Garde-fous stricts pour les migrations Prisma et la protection des données PostgreSQL
---

# Règles de Sécurité Prisma & Migrations SQL (Anti-Perte de Données)

## 1. Commandes strictement interdites (Zéro tolérance)
Il est **formellement interdit** d'exécuter l'une des actions suivantes sans autorisation écrite explicite de l'utilisateur dans le tour courant :
- `prisma migrate reset` (y compris avec `--force` ou `--skip-seed`)
- `prisma db push --force-reset` ou `prisma db push --accept-data-loss`
- Accepter une demande interactive de réinitialisation de base proposée par `prisma migrate dev` en cas de *drift*
- Exécuter des requêtes SQL destructives (`DROP DATABASE`, `DROP SCHEMA`, `DROP TABLE`, `TRUNCATE`) sur une base existante

## 2. Protocole obligatoire pour toute évolution de schéma
1. **Génération contrôlée :** Toujours créer la migration avec `prisma migrate dev --create-only --name <nom_explicite>` avant de l'appliquer.
2. **Revue du SQL généré :** Lire systématiquement le fichier `prisma/migrations/<timestamp>_<nom>/migration.sql` généré et vérifier qu'il ne contient aucun `DROP TABLE` ou `DROP COLUMN` involontaire.
3. **Renommage sans perte :** Si une table ou une colonne est renommée dans `schema.prisma`, éditer manuellement le fichier `migration.sql` pour remplacer le couple `DROP` + `ADD` par `ALTER TABLE ... RENAME TO ...` ou `ALTER TABLE ... RENAME COLUMN ... TO ...`.
4. **Immutabilité de l'historique :** Ne jamais modifier ni supprimer un fichier de migration déjà appliqué dans `prisma/migrations/`. Toute correction doit passer par une **nouvelle** migration incrémentale.

## 3. Ajout de colonnes `NOT NULL` sur des tables existantes
Pour éviter tout échec de migration sur des tables contenant déjà des données :
- Fournir une valeur `@default(...)` sûre dès l'ajout de la colonne, **OU**
- Appliquer une migration en 3 étapes dans le même `migration.sql` :
  1. `ALTER TABLE ... ADD COLUMN <col> <type>;` (nullable)
  2. `UPDATE ... SET <col> = <valeur_metier> WHERE <col> IS NULL;`
  3. `ALTER TABLE ... ALTER COLUMN <col> SET NOT NULL;`

## 4. Conduite à tenir en cas de Schema Drift ou d'erreur
- **Ne jamais réinitialiser la base pour « débloquer » une erreur.**
- Arrêter immédiatement l'exécution, lancer `prisma migrate status`, diagnostiquer la cause exacte (migration modifiée, divergence manuelle, verrou DLL `EPERM` sous Windows si la stack tourne), et proposer à l'utilisateur une résolution non destructive (`prisma migrate resolve` ou nouvelle migration corrective).

## 5. Idempotence obligatoire des Seeds
- Tout script `seed.ts` doit être **100 % idempotent** (`upsert` ou `createMany({ skipDuplicates: true })`).
- Un seed ne doit jamais exécuter de `deleteMany()` global sur des données métier ou des référentiels déjà configurés par un tenant.
