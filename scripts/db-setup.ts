import { loadRootEnv, runCommand } from "./load-env.js";

const KAFKA_TOPICS = [
  "auth.events",
  "auth.events.dlt",
  "commercial.events",
  "commercial.events.dlt"
] as const;

async function ensureKafkaTopics(): Promise<void> {
  console.log("[db:setup] Vérification / création idempotente des topics Kafka...");
  try {
    for (const topic of KAFKA_TOPICS) {
      await runCommand(
        "docker",
        [
          "compose",
          "exec",
          "-T",
          "kafka",
          "/opt/kafka/bin/kafka-topics.sh",
          "--bootstrap-server",
          "localhost:9092",
          "--create",
          "--if-not-exists",
          "--topic",
          topic,
          "--partitions",
          "1",
          "--replication-factor",
          "1"
        ],
        { silent: true }
      );
    }
    console.log(`[db:setup] Topics Kafka prêts : ${KAFKA_TOPICS.join(", ")}`);
  } catch {
    console.warn(
      "[db:setup] Conteneur Kafka non joignable — création des topics ignorée (lancez `pnpm infra:up` si nécessaire)."
    );
  }
}

async function main(): Promise<void> {
  loadRootEnv();

  console.log("[db:setup] 1/4 — Génération des clients Prisma...");
  await runCommand("pnpm", ["prisma:generate"]);

  console.log("[db:setup] 2/4 — Application des migrations Prisma (auth-service, audit-service)...");
  await runCommand("pnpm", ["--filter", "@repo/auth-service", "exec", "prisma", "migrate", "deploy"]);
  await runCommand("pnpm", ["--filter", "@repo/audit-service", "exec", "prisma", "migrate", "deploy"]);

  console.log("[db:setup] 3/4 — Initialisation des topics Kafka...");
  await ensureKafkaTopics();

  console.log("[db:setup] 4/4 — Exécution du seed idempotent (auth-service)...");
  await runCommand("pnpm", ["--filter", "@repo/auth-service", "prisma:seed"]);

  console.log("[db:setup] Base de données et topics prêts.");
}

main().catch((error: unknown) => {
  console.error("[db:setup] Échec :", error instanceof Error ? error.message : error);
  process.exit(1);
});
