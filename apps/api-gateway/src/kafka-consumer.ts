import { Kafka, type Consumer, type Producer } from "kafkajs";
import { KAFKA_TOPICS, authEventSchema } from "@repo/events";
import { buildRbacCacheKey, type RbacCache } from "./rbac-cache.js";

const MAX_RETRIES = 3;

export async function handleAuthEventForGateway(
  rawEvent: unknown,
  cache: RbacCache
): Promise<string[]> {
  const parsed = authEventSchema.parse(rawEvent);
  if (parsed.event_type !== "auth.permissions.updated" || !parsed.tenant_id) {
    return [];
  }

  const invalidatedKeys: string[] = [];
  for (const userId of parsed.payload.affected_user_ids) {
    const key = buildRbacCacheKey(parsed.tenant_id, userId);
    await cache.del(key);
    invalidatedKeys.push(key);
  }
  return invalidatedKeys;
}

export class GatewayKafkaConsumer {
  private readonly consumer: Consumer;
  private readonly dltProducer: Producer;
  private running = false;

  constructor(
    brokers: string[],
    private readonly cache: RbacCache,
    groupId = "api-gateway-rbac"
  ) {
    const kafka = new Kafka({ clientId: "api-gateway", brokers });
    this.consumer = kafka.consumer({ groupId });
    this.dltProducer = kafka.producer();
  }

  async start(): Promise<void> {
    if (this.running) return;
    await this.dltProducer.connect();
    await this.consumer.connect();
    await this.consumer.subscribe({ topic: KAFKA_TOPICS.AUTH_EVENTS, fromBeginning: false });
    this.running = true;

    await this.consumer.run({
      eachMessage: async ({ message }) => {
        const rawValue = message.value?.toString("utf-8");
        if (!rawValue) return;

        let lastError: unknown;
        for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
          try {
            const parsed = JSON.parse(rawValue) as unknown;
            await handleAuthEventForGateway(parsed, this.cache);
            return;
          } catch (error) {
            lastError = error;
            if (attempt < MAX_RETRIES) {
              await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** (attempt - 1)));
            }
          }
        }

        await this.dltProducer.send({
          topic: KAFKA_TOPICS.AUTH_EVENTS_DLT,
          messages: [
            {
              key: message.key,
              value: JSON.stringify({
                original_message: rawValue,
                consumer_group: "api-gateway-rbac",
                cause: lastError instanceof Error ? lastError.message : String(lastError),
                failed_at: new Date().toISOString()
              })
            }
          ]
        });
      }
    });
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;
    await this.consumer.disconnect();
    await this.dltProducer.disconnect();
  }
}
