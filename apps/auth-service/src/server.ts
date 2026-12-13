import { buildApp, SERVICE_NAME } from "./app.js";
import { loadAuthConfig } from "./config.js";
import { KafkaAuthEventPublisher } from "./lib/kafka.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { PrismaAuthRepository } from "./lib/repository.js";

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
  logger.info("Shutting down gracefully...");
  await app.close();
  await eventPublisher.disconnect();
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

try {
  await app.listen({ port, host });
  logger.info(`${SERVICE_NAME} listening`, { url: `http://${host}:${port}` });
} catch (error) {
  logger.error(`${SERVICE_NAME} startup failed`, error);
  process.exit(1);
}
