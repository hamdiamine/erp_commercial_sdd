import crypto from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/index.js";
import type { KafkaEvent } from "@repo/events";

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

export interface ListAuditLogsParams {
  page: number;
  limit: number;
  event_type?: string | undefined;
  user_id?: string | undefined;
}

export interface AuditRepository {
  /**
   * Idempotently inserts an audit event keyed by event_id.
   * Returns { inserted: true } if newly persisted, or { inserted: false } if duplicate.
   */
  recordEventIdempotent(event: KafkaEvent): Promise<{ inserted: boolean }>;
  findByEventId(eventId: string): Promise<AuditLogRecord | null>;
  listByTenant(
    tenantId: string,
    params: ListAuditLogsParams
  ): Promise<{ data: AuditLogRecord[]; total: number }>;
}

export class PrismaAuditRepository implements AuditRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async recordEventIdempotent(event: KafkaEvent): Promise<{ inserted: boolean }> {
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

  async listByTenant(
    tenantId: string,
    params: ListAuditLogsParams
  ): Promise<{ data: AuditLogRecord[]; total: number }> {
    const where: Prisma.AuditLogWhereInput = {
      tenant_id: tenantId,
      ...(params.event_type ? { event_type: params.event_type } : {}),
      ...(params.user_id ? { user_id: params.user_id } : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { occurred_at: "desc" },
        skip: (params.page - 1) * params.limit,
        take: params.limit
      }),
      this.prisma.auditLog.count({ where })
    ]);

    return {
      data: rows.map((row) => ({
        ...row,
        payload: row.payload as Record<string, unknown>
      })),
      total
    };
  }
}

export class InMemoryAuditRepository implements AuditRepository {
  private readonly byEventId = new Map<string, AuditLogRecord>();

  async recordEventIdempotent(event: KafkaEvent): Promise<{ inserted: boolean }> {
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

  async listByTenant(
    tenantId: string,
    params: ListAuditLogsParams
  ): Promise<{ data: AuditLogRecord[]; total: number }> {
    const filtered = Array.from(this.byEventId.values())
      .filter((r) => r.tenant_id === tenantId)
      .filter((r) => (params.event_type ? r.event_type === params.event_type : true))
      .filter((r) => (params.user_id ? r.user_id === params.user_id : true))
      .sort((a, b) => b.occurred_at.getTime() - a.occurred_at.getTime());

    const start = (params.page - 1) * params.limit;
    return {
      data: filtered.slice(start, start + params.limit),
      total: filtered.length
    };
  }

  count(): number {
    return this.byEventId.size;
  }
}
