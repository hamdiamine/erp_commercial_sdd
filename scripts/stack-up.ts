import { loadRootEnv, runCommand } from "./load-env.js";

async function main(): Promise<void> {
  loadRootEnv();

  console.log("[stack:up] Étape 1/3 — Démarrage de l'infrastructure Docker (PostgreSQL, Redis, Kafka)...");
  await runCommand("pnpm", ["infra:up"]);

  console.log("[stack:up] Étape 2/3 — Préparation des bases de données, topics Kafka et seed...");
  await runCommand("pnpm", ["db:setup"]);

  console.log("[stack:up] Étape 3/3 — Démarrage parallèle des applications (apps/*)...");
  await runCommand("pnpm", ["dev"]);
}

main().catch((error: unknown) => {
  console.error("[stack:up] Échec :", error instanceof Error ? error.message : error);
  process.exit(1);
});
