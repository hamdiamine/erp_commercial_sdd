import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type { VatRateRecord, VatRepository } from "./vat.repository.js";
import type {
  CreateVatBody,
  ListVatQuery,
  UpdateVatBody,
  UpdateVatStatusBody
} from "./vat.schema.js";

export interface VatActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface VatRateDto {
  id: string;
  tenant_id: string;
  code: string;
  taux: string;
  libelle: string;
  libelle_ar: string | null;
  statut: VatRateRecord["statut"];
  version_lock: number;
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function toDto(record: VatRateRecord): VatRateDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    taux: record.taux,
    libelle: record.libelle,
    libelle_ar: record.libelle_ar,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

export class VatService {
  constructor(
    private readonly repository: VatRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(ctx: VatActorContext, query: ListVatQuery = {}): Promise<VatRateDto[]> {
    const search = (query.q ?? query.search)?.trim().toLowerCase();
    const rows = await this.repository.findManyByTenant(ctx.tenantId, query.statut);
    return rows
      .filter((row) => {
        if (!search) return true;
        return (
          row.code.toLowerCase().includes(search) ||
          row.libelle.toLowerCase().includes(search) ||
          (row.libelle_ar ?? "").toLowerCase().includes(search) ||
          row.taux.includes(search)
        );
      })
      .map(toDto);
  }

  async getById(ctx: VatActorContext, id: string): Promise<VatRateDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "VAT rate not found");
    }
    return toDto(record);
  }

  async create(ctx: VatActorContext, body: CreateVatBody): Promise<VatRateDto> {
    const normalizedCode = normalizeCode(body.code);
    const duplicate = await this.repository.findByCodeInTenant(ctx.tenantId, normalizedCode);
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-TVA-001",
        `VAT rate code '${normalizedCode}' already exists for this tenant`
      );
    }

    const created = await this.repository.create(ctx.tenantId, {
      code: normalizedCode,
      taux: body.taux,
      libelle: body.libelle.trim(),
      libelle_ar: body.libelle_ar?.trim() || null,
      created_by: ctx.userId
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "VAT_RATE",
        entity_id: created.id,
        code: created.code,
        summary: {
          taux: created.taux,
          libelle: created.libelle
        }
      }
    });

    return toDto(created);
  }

  async update(ctx: VatActorContext, id: string, body: UpdateVatBody): Promise<VatRateDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "VAT rate not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "VAT rate was modified by another request"
      );
    }

    const changedFields: string[] = [];
    let normalizedCode: string | undefined;

    if (body.code !== undefined) {
      normalizedCode = normalizeCode(body.code);
      if (normalizedCode !== existing.code) {
        const duplicate = await this.repository.findByCodeInTenant(
          ctx.tenantId,
          normalizedCode,
          existing.id
        );
        if (duplicate) {
          throw new AppError(
            409,
            "ERR-TVA-001",
            `VAT rate code '${normalizedCode}' already exists for this tenant`
          );
        }
        changedFields.push("code");
      }
    }

    if (body.taux !== undefined && body.taux !== existing.taux) {
      changedFields.push("taux");
    }
    if (body.libelle !== undefined && body.libelle.trim() !== existing.libelle) {
      changedFields.push("libelle");
    }
    if (body.libelle_ar !== undefined && (body.libelle_ar?.trim() || null) !== existing.libelle_ar) {
      changedFields.push("libelle_ar");
    }

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
      ...(body.taux !== undefined ? { taux: body.taux } : {}),
      ...(body.libelle !== undefined ? { libelle: body.libelle.trim() } : {}),
      ...(body.libelle_ar !== undefined ? { libelle_ar: body.libelle_ar?.trim() || null } : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "VAT rate was modified by another request"
      );
    }

    if (changedFields.length > 0) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.updated",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "VAT_RATE",
          entity_id: updated.id,
          code: updated.code,
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toDto(updated);
  }

  async updateStatus(
    ctx: VatActorContext,
    id: string,
    body: UpdateVatStatusBody
  ): Promise<VatRateDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "VAT rate not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "VAT rate was modified by another request"
      );
    }

    if (body.statut === "INACTIF") {
      const activeRefs = await this.repository.countActiveReferences(ctx.tenantId, id);
      if (activeRefs > 0) {
        throw new AppError(
          409,
          "ERR-TVA-IN-USE",
          "Cannot deactivate a VAT rate referenced by active article families"
        );
      }
    }

    const updated = await this.repository.updateStatus(
      ctx.tenantId,
      id,
      body.statut,
      ctx.userId,
      body.version_lock
    );
    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "VAT rate was modified by another request"
      );
    }

    if (existing.statut !== updated.statut) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.status_changed",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          entity_type: "VAT_RATE",
          entity_id: updated.id,
          code: updated.code,
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toDto(updated);
  }
}
