import crypto from "node:crypto";
import { Prisma, type PrismaClient } from "./generated/prisma/index.js";
import type { AuthEvent } from "@repo/events";

export interface AuditLogRecord {
  id: string;
  event_id: string;
  event_type: string;
  event_version: number;
  tenant_id: string | null;
  user_id: string | null;
  correlation_id: string;
  payload: Record<string, unknown>;
  occurred_at: Date;
  received_at: Date;
}

export interface AuditRepository {
  /**
   * Idempotently inserts an audit event keyed by event_id.
   * Returns { inserted: true } if newly persisted, or { inserted: false } if duplicate.
   */
  recordEventIdempotent(event: AuthEvent): Promise<{ inserted: boolean }>;
  findByEventId(eventId: string): Promise<AuditLogRecord | null>;
  listByTenant(tenantId: string): Promise<AuditLogRecord[]>;
}

export class PrismaAuditRepository implements AuditRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async recordEventIdempotent(event: AuthEvent): Promise<{ inserted: boolean }> {
    try {
      await this.prisma.auditLog.create({
        data: {
          event_id: event.event_id,
          event_type: event.event_type,
          event_version: event.event_version,
          tenant_id: event.tenant_id,
          user_id: event.user_id,
          correlation_id: event.correlation_id,
          payload: event.payload as Prisma.InputJsonValue,
          occurred_at: new Date(event.timestamp)
        }
      });
      return { inserted: true };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        // Duplicate event_id -> idempotent no-op
        return { inserted: false };
      }
      throw error;
    }
  }

  async findByEventId(eventId: string): Promise<AuditLogRecord | null> {
    const row = await this.prisma.auditLog.findUnique({ where: { event_id: eventId } });
    if (!row) return null;
    return {
      ...row,
      payload: row.payload as Record<string, unknown>
    };
  }

  async listByTenant(tenantId: string): Promise<AuditLogRecord[]> {
    const rows = await this.prisma.auditLog.findMany({
      where: { tenant_id: tenantId },
      orderBy: { occurred_at: "desc" }
    });
    return rows.map((row) => ({
      ...row,
      payload: row.payload as Record<string, unknown>
    }));
  }
}

export class InMemoryAuditRepository implements AuditRepository {
  private readonly byEventId = new Map<string, AuditLogRecord>();

  async recordEventIdempotent(event: AuthEvent): Promise<{ inserted: boolean }> {
    if (this.byEventId.has(event.event_id)) {
      return { inserted: false };
    }
    this.byEventId.set(event.event_id, {
      id: crypto.randomUUID(),
      event_id: event.event_id,
      event_type: event.event_type,
      event_version: event.event_version,
      tenant_id: event.tenant_id,
      user_id: event.user_id,
      correlation_id: event.correlation_id,
      payload: event.payload as Record<string, unknown>,
      occurred_at: new Date(event.timestamp),
      received_at: new Date()
    });
    return { inserted: true };
  }

  async findByEventId(eventId: string): Promise<AuditLogRecord | null> {
    return this.byEventId.get(eventId) ?? null;
  }

  async listByTenant(tenantId: string): Promise<AuditLogRecord[]> {
    return Array.from(this.byEventId.values())
      .filter((r) => r.tenant_id === tenantId)
      .sort((a, b) => b.occurred_at.getTime() - a.occurred_at.getTime());
  }

  count(): number {
    return this.byEventId.size;
  }
}
