import { Kafka, type Producer } from "kafkajs";
import {
  commercialEventSchema,
  KAFKA_TOPICS,
  type CommercialEvent
} from "@repo/events";

export interface CommercialEventPublisher {
  publish(event: CommercialEvent): Promise<void>;
  disconnect(): Promise<void>;
}

export class KafkaCommercialEventPublisher implements CommercialEventPublisher {
  private readonly producer: Producer;
  private connected = false;

  constructor(brokers: string[], clientId = "commercial-service") {
    const kafka = new Kafka({ clientId, brokers });
    this.producer = kafka.producer();
  }

  async publish(event: CommercialEvent): Promise<void> {
    const validated = commercialEventSchema.parse(event);
    if (!this.connected) {
      await this.producer.connect();
      this.connected = true;
    }

    await this.producer.send({
      topic: KAFKA_TOPICS.COMMERCIAL_EVENTS,
      messages: [
        {
          key: validated.tenant_id ?? validated.event_id,
          value: JSON.stringify(validated)
        }
      ]
    });
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.producer.disconnect();
      this.connected = false;
    }
  }
}

export class InMemoryCommercialEventPublisher implements CommercialEventPublisher {
  public readonly events: CommercialEvent[] = [];

  async publish(event: CommercialEvent): Promise<void> {
    const validated = commercialEventSchema.parse(event);
    this.events.push(validated);
  }

  async disconnect(): Promise<void> {
    // no-op
  }
}
