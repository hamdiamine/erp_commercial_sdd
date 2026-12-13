import crypto from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import type { AuthEvent, CommercialEvent } from "@repo/events";
import { buildApp } from "./app.js";
import { InMemoryAuditRepository } from "./modules/audit/audit.repository.js";
import {
  handleAuthAuditEvent,
  handleCommercialAuditEvent
} from "./modules/audit/audit.consumer.js";
import { AuditService } from "./modules/audit/audit.service.js";

describe("audit-service — modular architecture, idempotency & tenant isolation", () => {
  const repo = new InMemoryAuditRepository();
  const auditService = new AuditService(repo);
  const app = buildApp({ repository: repo });

  afterAll(async () => {
    await app.close();
  });

  it("GET /health returns status ok and service name", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok", service: "audit-service" });
  });

  it("persists auth.events asynchronously and deduplicates duplicate event_id idempotently", async () => {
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

    const first = await handleAuthAuditEvent(loggedInEvent, auditService);
    expect(first.inserted).toBe(true);

    // Re-delivery of exact same event_id -> idempotent no-op
    const duplicate = await handleAuthAuditEvent(loggedInEvent, auditService);
    expect(duplicate.inserted).toBe(false);

    const saved = await auditService.findByEventId(eventId);
    expect(saved).not.toBeNull();
    expect(saved?.tenant_id).toBe(tenantId);
    expect(saved?.event_type).toBe("auth.user.logged_in");
  });

  it("persists commercial.events and enforces strict cross-tenant isolation on GET /api/audit-logs", async () => {
    const tenantA = crypto.randomUUID();
    const tenantB = crypto.randomUUID();
    const userA = crypto.randomUUID();
    const userB = crypto.randomUUID();

    const failedEventA: AuthEvent = {
      event_id: crypto.randomUUID(),
      event_type: "auth.user.login_failed",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: tenantA,
      user_id: userA,
      correlation_id: crypto.randomUUID(),
      payload: {
        identifier: "admin-a@alpha.tn",
        reason: "INVALID_CREDENTIALS",
        ip_address: "127.0.0.1"
      }
    };

    const invoiceEventB: CommercialEvent = {
      event_id: crypto.randomUUID(),
      event_type: "commercial.invoice.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: tenantB,
      user_id: userB,
      correlation_id: crypto.randomUUID(),
      payload: {
        invoice_id: crypto.randomUUID(),
        customer_id: crypto.randomUUID(),
        total_ttc: "1250.500"
      }
    };

    await handleAuthAuditEvent(failedEventA, auditService);
    await handleCommercialAuditEvent(invoiceEventB, auditService);

    // Missing internal headers -> 401
    const unauthRes = await app.inject({ method: "GET", url: "/api/audit-logs" });
    expect(unauthRes.statusCode).toBe(401);

    // Tenant A only sees Tenant A's logs, never Tenant B's
    const resA = await app.inject({
      method: "GET",
      url: "/api/audit-logs",
      headers: {
        "x-tenant-id": tenantA,
        "x-user-id": userA
      }
    });
    expect(resA.statusCode).toBe(200);
    const bodyA = resA.json<{
      data: Array<{ tenant_id: string; event_type: string }>;
      meta: { total: number };
    }>();
    expect(bodyA.meta.total).toBe(1);
    expect(bodyA.data.every((row) => row.tenant_id === tenantA)).toBe(true);
    expect(bodyA.data[0]?.event_type).toBe("auth.user.login_failed");
  });
});
