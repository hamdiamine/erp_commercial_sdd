import { buildApp, SERVICE_NAME } from "./app.js";

const port = Number(process.env["COMMERCIAL_SERVICE_PORT"] ?? 3002);
const host = process.env["HOST"] ?? "0.0.0.0";

const app = buildApp();

try {
  await app.listen({ port, host });
  console.log(`[${SERVICE_NAME}] listening on http://${host}:${port}`);
} catch (error) {
  console.error(`[${SERVICE_NAME}] startup failed`, error);
  process.exit(1);
}
