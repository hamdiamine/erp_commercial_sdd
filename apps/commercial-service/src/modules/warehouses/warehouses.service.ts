import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type { WarehouseRecord, WarehousesRepository } from "./warehouses.repository.js";
import type {
  CreateWarehouseBody,
  ListWarehousesQuery,
  UpdateWarehouseBody,
  UpdateWarehouseStatusBody
} from "./warehouses.schema.js";

export interface WarehouseActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface WarehouseDto {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  adresse: string | null;
  type_depot: "PRINCIPAL" | "SAV" | "DEMO" | "TRANSIT" | "AUTRE";
  est_defaut: boolean;
  statut: "ACTIF" | "INACTIF";
  version_lock: number;
}

function normalizeNullableString(val: string | null | undefined): string | null {
  if (val === undefined || val === null) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toDto(record: WarehouseRecord): WarehouseDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    adresse: record.adresse,
    type_depot: record.type_depot,
    est_defaut: record.est_defaut,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

export class WarehousesService {
  constructor(
    private readonly repository: WarehousesRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: WarehouseActorContext,
    query: ListWarehousesQuery
  ): Promise<{ data: WarehouseDto[] }> {
    const items = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(query.statut ? { statut: query.statut } : {}),
      ...(query.type_depot ? { type_depot: query.type_depot } : {}),
      ...(query.search ? { search: query.search } : {})
    });
    return { data: items.map(toDto) };
  }

  async getById(ctx: WarehouseActorContext, id: string): Promise<WarehouseDto> {
    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
    }
    return toDto(record);
  }

  async create(ctx: WarehouseActorContext, body: CreateWarehouseBody): Promise<WarehouseDto> {
    const normalizedCode = body.code.trim().toUpperCase();
    const existing = await this.repository.findByCode(ctx.tenantId, normalizedCode);
    if (existing) {
      throw new AppError(
        409,
        "ERR-STK-DUPLICATE-WAREHOUSE-CODE",
        `Warehouse code "${normalizedCode}" already exists`
      );
    }

    const existingDefault = await this.repository.findDefaultByTenant(ctx.tenantId);
    const shouldBeDefault = body.est_defaut || existingDefault === null;

    const created = await this.repository.create(ctx.tenantId, {
      code: normalizedCode,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: normalizeNullableString(body.libelle_ar),
      adresse: normalizeNullableString(body.adresse),
      type_depot: body.type_depot,
      est_defaut: shouldBeDefault,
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
        entity_type: "WAREHOUSE",
        entity_id: created.id,
        code: created.code,
        summary: {
          libelle_fr: created.libelle_fr,
          type_depot: created.type_depot,
          est_defaut: created.est_defaut
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: WarehouseActorContext,
    id: string,
    body: UpdateWarehouseBody
  ): Promise<WarehouseDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
    }

    const nextCode =
      body.code !== undefined ? body.code.trim().toUpperCase() : existing.code;
    if (nextCode !== existing.code) {
      const dup = await this.repository.findByCode(ctx.tenantId, nextCode, id);
      if (dup) {
        throw new AppError(
          409,
          "ERR-STK-DUPLICATE-WAREHOUSE-CODE",
          `Warehouse code "${nextCode}" already exists`
        );
      }
    }

    const changedFields: string[] = [];
    if (body.code !== undefined) changedFields.push("code");
    if (body.libelle_fr !== undefined) changedFields.push("libelle_fr");
    if (body.libelle_ar !== undefined) changedFields.push("libelle_ar");
    if (body.adresse !== undefined) changedFields.push("adresse");
    if (body.type_depot !== undefined) changedFields.push("type_depot");

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(body.code !== undefined ? { code: nextCode } : {}),
      ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
      ...(body.libelle_ar !== undefined
        ? { libelle_ar: normalizeNullableString(body.libelle_ar) }
        : {}),
      ...(body.adresse !== undefined ? { adresse: normalizeNullableString(body.adresse) } : {}),
      ...(body.type_depot !== undefined ? { type_depot: body.type_depot } : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Warehouse was modified by another request"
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
          entity_type: "WAREHOUSE",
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
    ctx: WarehouseActorContext,
    id: string,
    body: UpdateWarehouseStatusBody
  ): Promise<WarehouseDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
    }

    if (body.statut === "INACTIF") {
      if (existing.est_defaut) {
        throw new AppError(
          409,
          "ERR-STK-CANNOT-DEACTIVATE-DEFAULT-WAREHOUSE",
          "Cannot deactivate the current default warehouse. Designate another default warehouse first."
        );
      }
      const hasStock = await this.repository.hasNonZeroStock(ctx.tenantId, id);
      if (hasStock) {
        throw new AppError(
          409,
          "ERR-STK-WAREHOUSE-HAS-STOCK",
          "Cannot deactivate a warehouse with non-zero physical or reserved stock."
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
        "Warehouse was modified by another request"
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
          entity_type: "WAREHOUSE",
          entity_id: updated.id,
          code: updated.code,
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toDto(updated);
  }

  async setDefault(ctx: WarehouseActorContext, id: string): Promise<WarehouseDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
    }
    if (existing.statut !== "ACTIF") {
      throw new AppError(
        409,
        "ERR-STK-WAREHOUSE-INACTIVE",
        "Cannot set an inactive warehouse as default"
      );
    }

    const updated = await this.repository.setDefaultAtomically(ctx.tenantId, id, ctx.userId);
    if (!updated) {
      throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
    }

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.updated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "WAREHOUSE",
        entity_id: updated.id,
        code: updated.code,
        changed_fields: ["est_defaut"],
        version_lock: updated.version_lock
      }
    });

    return toDto(updated);
  }
}
