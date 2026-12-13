import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import type { AuthEvent } from "@repo/events";
import { handleAuthAuditEvent } from "./kafka-consumer.js";
import { InMemoryAuditRepository } from "./repository.js";

describe("audit-service — async Kafka consumer & idempotency", () => {
  it("persists auth.events asynchronously and deduplicates duplicate event_id idempotently", async () => {
    const repo = new InMemoryAuditRepository();
    const tenantId = crypto.randomUUID();
    const userId = crypto.randomUUID();
    const eventId = crypto.randomUUID();

    const loggedInEvent: AuthEvent = {
      event_id: eventId,
      event_type: "auth.user.logged_in",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: tenantId,
      user_id: userId,
      correlation_id: crypto.randomUUID(),
      payload: {
        ip_address: "127.0.0.1",
        user_agent: "Vitest/1.0"
      }
    };

    const first = await handleAuthAuditEvent(loggedInEvent, repo);
    expect(first.inserted).toBe(true);
    expect(repo.count()).toBe(1);

    // Re-delivery of exact same event_id -> idempotent no-op
    const duplicate = await handleAuthAuditEvent(loggedInEvent, repo);
    expect(duplicate.inserted).toBe(false);
    expect(repo.count()).toBe(1);

    const saved = await repo.findByEventId(eventId);
    expect(saved).not.toBeNull();
    expect(saved?.tenant_id).toBe(tenantId);
    expect(saved?.event_type).toBe("auth.user.logged_in");
  });

  it("persists auth.user.login_failed and auth.permissions.updated with valid envelopes", async () => {
    const repo = new InMemoryAuditRepository();
    const tenantId = crypto.randomUUID();
    const userId = crypto.randomUUID();

    const failedEvent: AuthEvent = {
      event_id: crypto.randomUUID(),
      event_type: "auth.user.login_failed",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: tenantId,
      user_id: userId,
      correlation_id: crypto.randomUUID(),
      payload: {
        identifier: "admin-a@alpha.tn",
        reason: "INVALID_CREDENTIALS",
        ip_address: "127.0.0.1"
      }
    };

    const permsUpdatedEvent: AuthEvent = {
      event_id: crypto.randomUUID(),
      event_type: "auth.permissions.updated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: tenantId,
      user_id: userId,
      correlation_id: crypto.randomUUID(),
      payload: {
        affected_user_ids: [crypto.randomUUID()],
        role_id: crypto.randomUUID(),
        reason: "ROLE_PERMISSIONS_CHANGED"
      }
    };

    await handleAuthAuditEvent(failedEvent, repo);
    await handleAuthAuditEvent(permsUpdatedEvent, repo);

    const logs = await repo.listByTenant(tenantId);
    expect(logs).toHaveLength(2);
    expect(logs.map((l) => l.event_type).sort()).toEqual([
      "auth.permissions.updated",
      "auth.user.login_failed"
    ]);
  });
});
