import { buildApp, SERVICE_NAME } from "./app.js";
import { loadGatewayConfig } from "./config.js";
import { GatewayKafkaConsumer } from "./kafka-consumer.js";
import { RedisRbacCache } from "./rbac-cache.js";
import { HttpUpstreamClient } from "./upstream.js";

const port = Number(process.env["API_GATEWAY_PORT"] ?? 3000);
const host = process.env["HOST"] ?? "0.0.0.0";
const config = loadGatewayConfig();

const rbacCache = new RedisRbacCache(config.redisUrl);
const upstream = new HttpUpstreamClient(config.authServiceUrl, config.internalApiSecret);
const kafkaConsumer = new GatewayKafkaConsumer(config.kafkaBrokers, rbacCache);

const app = buildApp({
  config,
  rbacCache,
  upstream
});

const shutdown = async () => {
  await app.close();
  await kafkaConsumer.stop();
  await rbacCache.disconnect();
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
