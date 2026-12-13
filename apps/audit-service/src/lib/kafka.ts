import { Kafka, type Producer } from "kafkajs";
import type { KafkaTopic } from "@repo/events";

export function createKafkaClient(brokers: string[], clientId = "audit-service"): Kafka {
  return new Kafka({ clientId, brokers });
}

export async function publishToDeadLetterTopic(
  producer: Producer,
  dltTopic: KafkaTopic,
  input: {
    key: Buffer | string | null | undefined;
    rawValue: string;
    consumerGroup: string;
    cause: unknown;
  }
): Promise<void> {
  await producer.send({
    topic: dltTopic,
    messages: [
      {
        key: input.key ?? null,
        value: JSON.stringify({
          original_message: input.rawValue,
          consumer_group: input.consumerGroup,
          cause: input.cause instanceof Error ? input.cause.message : String(input.cause),
          failed_at: new Date().toISOString()
        })
      }
    ]
  });
}
