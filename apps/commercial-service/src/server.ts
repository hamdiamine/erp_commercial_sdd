import { buildApp, SERVICE_NAME } from "./app.js";
import { loadCommercialConfig } from "./config.js";
import { prisma } from "./prisma.js";

const config = loadCommercialConfig();
const app = buildApp({ config });

async function shutdown(signal: string): Promise<void> {
  console.log(`[${SERVICE_NAME}] received ${signal}, shutting down...`);
  try {
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  } catch (error) {
    console.error(`[${SERVICE_NAME}] shutdown error`, error);
    process.exit(1);
  }
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

try {
  await app.listen({ port: config.port, host: config.host });
  console.log(`[${SERVICE_NAME}] listening on http://${config.host}:${config.port}`);
} catch (error) {
  console.error(`[${SERVICE_NAME}] startup failed`, error);
  process.exit(1);
}
