import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { loadRootEnv, runCommand } from "./load-env.js";

const execFileAsync = promisify(execFile);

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

async function resolveDemoTenantId(): Promise<string | null> {
  if (process.env["SEED_TENANT_ID"]) {
    return process.env["SEED_TENANT_ID"];
  }
  const taxId = (process.env["SEED_TENANT_TAX_ID"] ?? "1234567/A/M/000").replace(/'/g, "''");
  try {
    const { stdout } = await execFileAsync("docker", [
      "compose",
      "exec",
      "-T",
      "postgres",
      "psql",
      "-U",
      "auth_user",
      "-d",
      "auth_db",
      "-t",
      "-A",
      "-c",
      `SELECT id FROM tenants WHERE tax_id = '${taxId}' LIMIT 1;`
    ]);
    const id = stdout.trim();
    return id.length > 0 ? id : null;
  } catch {
    return null;
  }
}

async function flushRedisRbacCache(): Promise<void> {
  try {
    await runCommand("docker", ["compose", "exec", "-T", "redis", "redis-cli", "FLUSHDB"], {
      silent: true
    });
    console.log("[db:setup] Cache Redis RBAC purgé.");
  } catch {
    console.warn("[db:setup] Conteneur Redis non joignable — purge du cache ignorée.");
  }
}

async function main(): Promise<void> {
  loadRootEnv();
  const skipGenerate = process.argv.includes("--skip-generate");

  if (skipGenerate) {
    console.log("[db:setup] 1/5 — Génération des clients Prisma ignorée (--skip-generate).");
  } else {
    console.log("[db:setup] 1/5 — Génération des clients Prisma...");
    await runCommand("pnpm", ["prisma:generate"]);
  }

  console.log(
    "[db:setup] 2/5 — Application des migrations Prisma (auth-service, commercial-service, audit-service)..."
  );
  await runCommand("pnpm", ["--filter", "@repo/auth-service", "exec", "prisma", "migrate", "deploy"]);
  await runCommand("pnpm", [
    "--filter",
    "@repo/commercial-service",
    "exec",
    "prisma",
    "migrate",
    "deploy"
  ]);
  await runCommand("pnpm", [
    "--filter",
    "@repo/audit-service",
    "exec",
    "prisma",
    "migrate",
    "deploy"
  ]);

  console.log("[db:setup] 3/5 — Initialisation des topics Kafka...");
  await ensureKafkaTopics();

  console.log("[db:setup] 4/5 — Exécution des seeds idempotents (auth-service & commercial-service)...");
  await runCommand("pnpm", ["--filter", "@repo/auth-service", "prisma:seed"]);

  const demoTenantId = await resolveDemoTenantId();
  if (demoTenantId) {
    process.env["SEED_TENANT_ID"] = demoTenantId;
    await runCommand("pnpm", ["--filter", "@repo/commercial-service", "prisma:seed"]);
  } else {
    console.warn(
      "[db:setup] Impossible de résoudre SEED_TENANT_ID depuis auth_db — seed commercial-service ignoré."
    );
  }

  console.log("[db:setup] 5/5 — Purge du cache Redis RBAC...");
  await flushRedisRbacCache();

  console.log("[db:setup] Base de données, seeds et topics prêts.");
}

main().catch((error: unknown) => {
  console.error("[db:setup] Échec :", error instanceof Error ? error.message : error);
  process.exit(1);
});
