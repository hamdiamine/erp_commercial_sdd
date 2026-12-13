export interface AuthServiceConfig {
  jwtSecret: string;
  jwtAccessTtlSeconds: number;
  refreshTokenTtlDays: number;
  internalApiSecret: string;
  cookieSecure: boolean;
  kafkaBrokers: string[];
}

export function loadAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthServiceConfig {
  const brokersRaw = env["KAFKA_BROKERS"] ?? "localhost:9092";
  return {
    jwtSecret: env["JWT_SECRET"] ?? "dev-change-me-in-production-min-32-chars-secret",
    jwtAccessTtlSeconds: Number(env["JWT_ACCESS_TTL_SECONDS"] ?? 900),
    refreshTokenTtlDays: Number(env["REFRESH_TOKEN_TTL_DAYS"] ?? 7),
    internalApiSecret: env["INTERNAL_API_SECRET"] ?? "dev-internal-gateway-secret-change-me",
    cookieSecure: (env["COOKIE_SECURE"] ?? "true") !== "false",
    kafkaBrokers: brokersRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
  };
}
