import { Kafka, type Consumer, type Producer } from "kafkajs";
import { KAFKA_TOPICS, authEventSchema } from "@repo/events";
import type { AuditRepository } from "./repository.js";

const MAX_RETRIES = 3;

export async function handleAuthAuditEvent(
  rawEvent: unknown,
  repository: AuditRepository
): Promise<{ inserted: boolean }> {
  const validated = authEventSchema.parse(rawEvent);
  return repository.recordEventIdempotent(validated);
}

export class AuditAuthKafkaConsumer {
  private readonly consumer: Consumer;
  private readonly dltProducer: Producer;
  private running = false;

  constructor(
    brokers: string[],
    private readonly repository: AuditRepository,
    groupId = "audit-service-auth"
  ) {
    const kafka = new Kafka({ clientId: "audit-service", brokers });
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
            await handleAuthAuditEvent(parsed, this.repository);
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
                consumer_group: "audit-service-auth",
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
