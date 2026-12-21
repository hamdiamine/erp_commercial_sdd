import { describe, expect, it } from "vitest";
import {
  KAFKA_TOPICS,
  authEventSchema,
  commercialEventSchema,
  kafkaEventSchema,
  tndAmountStringSchema
} from "./index.js";

const SAMPLE_ENVELOPE = {
  event_id: "11111111-1111-4111-8111-111111111111",
  event_version: 1,
  timestamp: "2026-12-13T10:00:00.000Z",
  tenant_id: "22222222-2222-4222-8222-222222222222",
  user_id: "33333333-3333-4333-8333-333333333333",
  correlation_id: "44444444-4444-4444-8444-444444444444"
};

describe("@repo/events contract schemas", () => {
  it("defines expected Kafka topic and DLT names", () => {
    expect(KAFKA_TOPICS.AUTH_EVENTS).toBe("auth.events");
    expect(KAFKA_TOPICS.AUTH_EVENTS_DLT).toBe("auth.events.dlt");
    expect(KAFKA_TOPICS.COMMERCIAL_EVENTS).toBe("commercial.events");
    expect(KAFKA_TOPICS.COMMERCIAL_EVENTS_DLT).toBe("commercial.events.dlt");
  });

  it("validates exact 3-decimal TND amount strings and rejects invalid formats", () => {
    expect(tndAmountStringSchema.safeParse("1250.500").success).toBe(true);
    expect(tndAmountStringSchema.safeParse("-10.000").success).toBe(true);
    expect(tndAmountStringSchema.safeParse("1250.50").success).toBe(false);
    expect(tndAmountStringSchema.safeParse("1250").success).toBe(false);
  });

  it("validates auth.permissions.updated event", () => {
    const result = authEventSchema.safeParse({
      ...SAMPLE_ENVELOPE,
      event_type: "auth.permissions.updated",
      payload: {
        affected_user_ids: ["55555555-5555-4555-8555-555555555555"],
        role_id: null,
        reason: "USER_ROLES_CHANGED"
      }
    });
    expect(result.success).toBe(true);
  });

  it("validates commercial.invoice.validated event", () => {
    const result = commercialEventSchema.safeParse({
      ...SAMPLE_ENVELOPE,
      event_type: "commercial.invoice.validated",
      payload: {
        invoice_id: "66666666-6666-4666-8666-666666666666",
        invoice_number: "FAC-2026-0001",
        customer_id: "77777777-7777-4777-8777-777777777777",
        total_ht: "1000.000",
        total_fodec: "10.000",
        total_tva: "191.900",
        stamp_duty: "1.000",
        total_ttc: "1202.900",
        vat_suspended: false,
        validated_at: "2026-12-13T10:05:00.000Z"
      }
    });
    expect(result.success).toBe(true);
  });

  it("validates commercial.payment.recorded and allocation events", () => {
    const recorded = commercialEventSchema.safeParse({
      ...SAMPLE_ENVELOPE,
      event_type: "commercial.payment.recorded",
      payload: {
        payment_id: "66666666-6666-4666-8666-666666666666",
        numero_reglement: "REG-2026-00001",
        customer_id: "77777777-7777-4777-8777-777777777777",
        mode_reglement: "VIREMENT",
        statut: "ENCAISSE",
        compte_tresorerie_id: "88888888-8888-4888-8888-888888888888",
        session_caisse_id: null,
        montant_encaisse_tnd: "990.000",
        montant_rs_tnd: "10.000",
        montant_total_tnd: "1000.000",
        montant_lettre_tnd: "1000.000",
        solde_non_lettre_tnd: "0.000",
        alerte_plafond_especes: false,
        date_reglement: "2026-06-15"
      }
    });
    expect(recorded.success).toBe(true);
  });

  it("rejects events missing required envelope fields", () => {
    const result = kafkaEventSchema.safeParse({
      event_type: "auth.user.logged_in",
      payload: {
        ip_address: "127.0.0.1",
        user_agent: "vitest"
      }
    });
    expect(result.success).toBe(false);
  });
});
