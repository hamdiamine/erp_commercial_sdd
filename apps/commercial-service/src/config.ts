export interface CommercialConfig {
  port: number;
  host: string;
  kafkaBrokers: string[];
  kafkaClientId: string;
  enableKafka: boolean;
}

export function loadCommercialConfig(env: NodeJS.ProcessEnv = process.env): CommercialConfig {
  const brokersRaw = env["KAFKA_BROKERS"] ?? "localhost:9092";
  return {
    port: Number(env["COMMERCIAL_SERVICE_PORT"] ?? 3002),
    host: env["HOST"] ?? "0.0.0.0",
    kafkaBrokers: brokersRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
    kafkaClientId: env["KAFKA_CLIENT_ID"] ?? "commercial-service",
    enableKafka: env["ENABLE_KAFKA"] !== "false"
  };
}
