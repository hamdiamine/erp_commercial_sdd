import { buildApp, SERVICE_NAME } from "./app.js";
import { loadAuditConfig } from "./lib/config.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { PrismaAuditRepository } from "./modules/audit/audit.repository.js";
import { AuditKafkaConsumer } from "./modules/audit/audit.consumer.js";
import { AuditService } from "./modules/audit/audit.service.js";

const config = loadAuditConfig();
const repository = new PrismaAuditRepository(prisma);
const auditService = new AuditService(repository);
const kafkaConsumer = new AuditKafkaConsumer(config.kafkaBrokers, auditService, {
  authGroupId: config.authGroupId,
  commercialGroupId: config.commercialGroupId
});

const app = buildApp({ repository });

const shutdown = async () => {
  logger.info("Shutting down gracefully...");
  await app.close();
  await kafkaConsumer.stop();
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

try {
  await kafkaConsumer.start();
  await app.listen({ port: config.port, host: config.host });
  logger.info(`${SERVICE_NAME} listening`, { url: `http://${config.host}:${config.port}` });
} catch (error) {
  logger.error(`${SERVICE_NAME} startup failed`, error);
  process.exit(1);
}
