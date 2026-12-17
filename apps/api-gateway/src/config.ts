export interface GatewayConfig {
  jwtSecret: string;
  internalApiSecret: string;
  authServiceUrl: string;
  commercialServiceUrl: string;
  redisUrl: string;
  kafkaBrokers: string[];
  rbacCacheTtlSeconds: number;
  corsOrigin: string;
}

export function loadGatewayConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  const brokersRaw = env["KAFKA_BROKERS"] ?? "localhost:9092";
  return {
    jwtSecret: env["JWT_SECRET"] ?? "dev-change-me-in-production-min-32-chars-secret",
    internalApiSecret: env["INTERNAL_API_SECRET"] ?? "dev-internal-gateway-secret-change-me",
    authServiceUrl: env["AUTH_SERVICE_URL"] ?? "http://localhost:3001",
    commercialServiceUrl: env["COMMERCIAL_SERVICE_URL"] ?? "http://localhost:3002",
    redisUrl: env["REDIS_URL"] ?? "redis://localhost:6379",
    kafkaBrokers: brokersRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
    rbacCacheTtlSeconds: Number(env["RBAC_CACHE_TTL_SECONDS"] ?? 900),
    corsOrigin: env["CORS_ORIGIN"] ?? "http://localhost:5173"
  };
}
