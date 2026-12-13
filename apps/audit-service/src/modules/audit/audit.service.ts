import type { KafkaEvent } from "@repo/events";
import type { AuditLogRecord, AuditRepository } from "./audit.repository.js";
import type { ListAuditLogsQuery } from "./audit.schema.js";

function serializeAuditLog(log: AuditLogRecord) {
  return {
    id: log.id,
    event_id: log.event_id,
    event_type: log.event_type,
    event_version: log.event_version,
    tenant_id: log.tenant_id,
    user_id: log.user_id,
    correlation_id: log.correlation_id,
    payload: log.payload,
    occurred_at: log.occurred_at.toISOString(),
    received_at: log.received_at.toISOString()
  };
}

/**
 * Pure domain/application service for audit persistence and tenant-scoped reads.
 * 100% HTTP-agnostic (no req/res references).
 */
export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  async recordEvent(event: KafkaEvent): Promise<{ inserted: boolean }> {
    return this.repository.recordEventIdempotent(event);
  }

  async findByEventId(eventId: string): Promise<AuditLogRecord | null> {
    return this.repository.findByEventId(eventId);
  }

  async listLogsByTenant(tenantId: string, query: ListAuditLogsQuery) {
    const result = await this.repository.listByTenant(tenantId, query);
    return {
      data: result.data.map(serializeAuditLog),
      meta: {
        page: query.page,
        limit: query.limit,
        total: result.total
      }
    };
  }
}
