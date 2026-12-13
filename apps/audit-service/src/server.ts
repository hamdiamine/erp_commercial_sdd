import { buildApp, SERVICE_NAME } from "./app.js";
import { AuditAuthKafkaConsumer } from "./kafka-consumer.js";
import { prisma } from "./prisma.js";
import { PrismaAuditRepository } from "./repository.js";

const port = Number(process.env["AUDIT_SERVICE_PORT"] ?? 3003);
const host = process.env["HOST"] ?? "0.0.0.0";
const brokersRaw = process.env["KAFKA_BROKERS"] ?? "localhost:9092";
const kafkaBrokers = brokersRaw
  .split(",")
  .map((s) => s.trim())
  .filter((s) => s.length > 0);

const repository = new PrismaAuditRepository(prisma);
const kafkaConsumer = new AuditAuthKafkaConsumer(kafkaBrokers, repository);
const app = buildApp();

const shutdown = async () => {
  await app.close();
  await kafkaConsumer.stop();
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

try {
  await kafkaConsumer.start();
  await app.listen({ port, host });
  console.log(`[${SERVICE_NAME}] listening on http://${host}:${port}`);
} catch (error) {
  console.error(`[${SERVICE_NAME}] startup failed`, error);
  process.exit(1);
}
