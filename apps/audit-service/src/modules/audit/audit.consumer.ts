import type { Consumer, Producer } from "kafkajs";
import { KAFKA_TOPICS, type KafkaTopic } from "@repo/events";
import { createKafkaClient, publishToDeadLetterTopic } from "../../lib/kafka.js";
import { authEventSchema, commercialEventSchema } from "./audit.schema.js";
import type { AuditService } from "./audit.service.js";

const MAX_RETRIES = 3;

export async function handleAuthAuditEvent(
  rawEvent: unknown,
  service: AuditService
): Promise<{ inserted: boolean }> {
  const validated = authEventSchema.parse(rawEvent);
  return service.recordEvent(validated);
}

export async function handleCommercialAuditEvent(
  rawEvent: unknown,
  service: AuditService
): Promise<{ inserted: boolean }> {
  const validated = commercialEventSchema.parse(rawEvent);
  return service.recordEvent(validated);
}

interface TopicSubscription {
  topic: KafkaTopic;
  dltTopic: KafkaTopic;
  groupId: string;
  handler: (rawEvent: unknown, service: AuditService) => Promise<{ inserted: boolean }>;
}

export class AuditKafkaConsumer {
  private readonly consumers: Consumer[] = [];
  private readonly dltProducer: Producer;
  private readonly subscriptions: TopicSubscription[];
  private readonly brokers: string[];
  private running = false;

  constructor(
    brokers: string[],
    private readonly service: AuditService,
    options: {
      authGroupId?: string;
      commercialGroupId?: string;
      enableCommercial?: boolean;
    } = {}
  ) {
    this.brokers = brokers;
    const kafka = createKafkaClient(brokers, "audit-service");
    this.dltProducer = kafka.producer();

    this.subscriptions = [
      {
        topic: KAFKA_TOPICS.AUTH_EVENTS,
        dltTopic: KAFKA_TOPICS.AUTH_EVENTS_DLT,
        groupId: options.authGroupId ?? "audit-service-auth",
        handler: handleAuthAuditEvent
      }
    ];

    if (options.enableCommercial !== false) {
      this.subscriptions.push({
        topic: KAFKA_TOPICS.COMMERCIAL_EVENTS,
        dltTopic: KAFKA_TOPICS.COMMERCIAL_EVENTS_DLT,
        groupId: options.commercialGroupId ?? "audit-service-commercial",
        handler: handleCommercialAuditEvent
      });
    }
  }

  async start(): Promise<void> {
    if (this.running) return;
    await this.dltProducer.connect();
    this.running = true;

    const kafka = createKafkaClient(this.brokers, "audit-service");

    for (const sub of this.subscriptions) {
      const consumer = kafka.consumer({ groupId: sub.groupId });
      this.consumers.push(consumer);
      await consumer.connect();
      await consumer.subscribe({ topic: sub.topic, fromBeginning: false });

      await consumer.run({
        eachMessage: async ({ message }) => {
          const rawValue = message.value?.toString("utf-8");
          if (!rawValue) return;

          let lastError: unknown;
          for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
            try {
              const parsed = JSON.parse(rawValue) as unknown;
              await sub.handler(parsed, this.service);
              return;
            } catch (error) {
              lastError = error;
              if (attempt < MAX_RETRIES) {
                await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** (attempt - 1)));
              }
            }
          }

          await publishToDeadLetterTopic(this.dltProducer, sub.dltTopic, {
            key: message.key,
            rawValue,
            consumerGroup: sub.groupId,
            cause: lastError
          });
        }
      });
    }
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;
    await Promise.all(this.consumers.map((c) => c.disconnect()));
    this.consumers.length = 0;
    await this.dltProducer.disconnect();
  }
}
