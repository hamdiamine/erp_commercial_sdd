export interface AuditServiceConfig {
  port: number;
  host: string;
  kafkaBrokers: string[];
  authGroupId: string;
  commercialGroupId: string;
}

export function loadAuditConfig(env: NodeJS.ProcessEnv = process.env): AuditServiceConfig {
  const brokersRaw = env["KAFKA_BROKERS"] ?? "localhost:9092";
  return {
    port: Number(env["AUDIT_SERVICE_PORT"] ?? 3003),
    host: env["HOST"] ?? "0.0.0.0",
    kafkaBrokers: brokersRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
    authGroupId: env["AUDIT_AUTH_GROUP_ID"] ?? "audit-service-auth",
    commercialGroupId: env["AUDIT_COMMERCIAL_GROUP_ID"] ?? "audit-service-commercial"
  };
}
