import { Kafka, type Producer } from "kafkajs";
import { KAFKA_TOPICS, authEventSchema, type AuthEvent } from "@repo/events";

export interface AuthEventPublisher {
  publish(event: AuthEvent): Promise<void>;
  connect?(): Promise<void>;
  disconnect?(): Promise<void>;
}

export class KafkaAuthEventPublisher implements AuthEventPublisher {
  private readonly producer: Producer;
  private connected = false;

  constructor(brokers: string[], clientId = "auth-service") {
    const kafka = new Kafka({ clientId, brokers });
    this.producer = kafka.producer();
  }

  async connect(): Promise<void> {
    if (!this.connected) {
      await this.producer.connect();
      this.connected = true;
    }
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.producer.disconnect();
      this.connected = false;
    }
  }

  async publish(event: AuthEvent): Promise<void> {
    const validated = authEventSchema.parse(event);
    if (!this.connected) {
      await this.connect();
    }

    await this.producer.send({
      topic: KAFKA_TOPICS.AUTH_EVENTS,
      messages: [
        {
          key: validated.tenant_id ?? validated.event_id,
          value: JSON.stringify(validated)
        }
      ]
    });
  }
}

export class NoopAuthEventPublisher implements AuthEventPublisher {
  async publish(event: AuthEvent): Promise<void> {
    authEventSchema.parse(event);
  }
}
