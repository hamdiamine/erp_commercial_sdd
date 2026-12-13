import { buildApp, SERVICE_NAME } from "./app.js";
import { loadAuthConfig } from "./config.js";
import { KafkaAuthEventPublisher } from "./events.js";
import { prisma } from "./prisma.js";
import { PrismaAuthRepository } from "./repository.js";

const port = Number(process.env["AUTH_SERVICE_PORT"] ?? 3001);
const host = process.env["HOST"] ?? "0.0.0.0";
const config = loadAuthConfig();
const eventPublisher = new KafkaAuthEventPublisher(config.kafkaBrokers);
const repository = new PrismaAuthRepository(prisma);

const app = buildApp({
  config,
  repository,
  eventPublisher
});

const shutdown = async () => {
  await app.close();
  await eventPublisher.disconnect();
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

try {
  await app.listen({ port, host });
  console.log(`[${SERVICE_NAME}] listening on http://${host}:${port}`);
} catch (error) {
  console.error(`[${SERVICE_NAME}] startup failed`, error);
  process.exit(1);
}
