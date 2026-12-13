import Fastify, { type FastifyInstance } from "fastify";

export const SERVICE_NAME = "commercial-service" as const;

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: false
  });

  app.get("/health", async () => {
    return {
      status: "ok",
      service: SERVICE_NAME
    };
  });

  return app;
}
