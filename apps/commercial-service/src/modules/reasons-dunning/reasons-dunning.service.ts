import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  ReasonActionRecord,
  ReasonsDunningRepository
} from "./reasons-dunning.repository.js";
import type {
  CreateReasonActionBody,
  ListReasonsDunningQuery,
  UpdateReasonActionBody,
  UpdateReasonActionStatusBody
} from "./reasons-dunning.schema.js";

export interface ReasonActionActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface ReasonActionDto {
  id: string;
  tenant_id: string;
  code: string;
  categorie_usage: ReasonActionRecord["categorie_usage"];
  libelle_fr: string;
  libelle_ar: string | null;
  mode_declenchement: ReasonActionRecord["mode_declenchement"];
  delai_apres_echeance_j: number | null;
  ordre_escalade: number | null;
  modele_message_code: string | null;
  statut: ReasonActionRecord["statut"];
  version_lock: number;
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function toDto(record: ReasonActionRecord): ReasonActionDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    categorie_usage: record.categorie_usage,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    mode_declenchement: record.mode_declenchement,
    delai_apres_echeance_j: record.delai_apres_echeance_j,
    ordre_escalade: record.ordre_escalade,
    modele_message_code: record.modele_message_code,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

export class ReasonsDunningService {
  constructor(
    private readonly repository: ReasonsDunningRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  private async validateRecoveryRules(
    tenantId: string,
    params: {
      categorie_usage: ReasonActionRecord["categorie_usage"];
      mode_declenchement: ReasonActionRecord["mode_declenchement"];
      delai_apres_echeance_j: number | null;
      ordre_escalade: number | null;
      statut: ReasonActionRecord["statut"];
      excludeId?: string;
    }
  ): Promise<void> {
    if (
      params.categorie_usage === "ACTION_RECOUVREMENT" &&
      params.mode_declenchement === "AUTOMATIQUE"
    ) {
      if (
        params.delai_apres_echeance_j === null ||
        params.delai_apres_echeance_j < 1 ||
        params.ordre_escalade === null ||
        params.ordre_escalade < 1
      ) {
        throw new AppError(
          400,
          "ERR-MOT-INVALID-RECOVERY",
          "Automatic recovery actions require delai_apres_echeance_j >= 1 and ordre_escalade >= 1"
        );
      }

      if (params.statut === "ACTIF") {
        const conflict = await this.repository.findActiveAutoByEscalationOrder(
          tenantId,
          params.ordre_escalade,
          params.excludeId
        );
        if (conflict) {
          throw new AppError(
            409,
            "ERR-MOT-001",
            `Escalation order ${String(params.ordre_escalade)} is already used by active automatic recovery action '${conflict.code}'`
          );
        }
      }
    }
  }

  async list(
    ctx: ReasonActionActorContext,
    query: ListReasonsDunningQuery = {}
  ): Promise<ReasonActionDto[]> {
    const search = (query.q ?? query.search)?.trim().toLowerCase();
    const rows = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(query.categorie_usage ? { categorie_usage: query.categorie_usage } : {}),
      ...(query.statut ? { statut: query.statut } : {})
    });

    return rows
      .filter((row) => {
        if (!search) return true;
        return (
          row.code.toLowerCase().includes(search) ||
          row.libelle_fr.toLowerCase().includes(search) ||
          (row.libelle_ar ?? "").toLowerCase().includes(search) ||
          (row.modele_message_code ?? "").toLowerCase().includes(search)
        );
      })
      .map(toDto);
  }

  async getById(ctx: ReasonActionActorContext, id: string): Promise<ReasonActionDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Reason or dunning action not found");
    }
    return toDto(record);
  }

  async create(
    ctx: ReasonActionActorContext,
    body: CreateReasonActionBody
  ): Promise<ReasonActionDto> {
    const normalizedCode = normalizeCode(body.code);
    const duplicate = await this.repository.findByCodeInTenant(ctx.tenantId, normalizedCode);
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-MOT-DUPLICATE",
        `Reason/action code '${normalizedCode}' already exists for this tenant`
      );
    }

    const isRecoveryAction = body.categorie_usage === "ACTION_RECOUVREMENT";
    const modeDeclenchement = isRecoveryAction ? (body.mode_declenchement ?? "MANUEL") : "MANUEL";
    const delai = isRecoveryAction ? (body.delai_apres_echeance_j ?? null) : null;
    const ordre = isRecoveryAction ? (body.ordre_escalade ?? null) : null;
    const modeleCode = isRecoveryAction ? (body.modele_message_code?.trim() || null) : null;

    await this.validateRecoveryRules(ctx.tenantId, {
      categorie_usage: body.categorie_usage,
      mode_declenchement: modeDeclenchement,
      delai_apres_echeance_j: delai,
      ordre_escalade: ordre,
      statut: "ACTIF"
    });

    const created = await this.repository.create(ctx.tenantId, {
      code: normalizedCode,
      categorie_usage: body.categorie_usage,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: body.libelle_ar?.trim() || null,
      mode_declenchement: modeDeclenchement,
      delai_apres_echeance_j: delai,
      ordre_escalade: ordre,
      modele_message_code: modeleCode,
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
        entity_type: "REASON_ACTION",
        entity_id: created.id,
        code: created.code,
        summary: {
          categorie_usage: created.categorie_usage,
          mode_declenchement: created.mode_declenchement,
          ordre_escalade: created.ordre_escalade
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: ReasonActionActorContext,
    id: string,
    body: UpdateReasonActionBody
  ): Promise<ReasonActionDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Reason or dunning action not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Reason or dunning action was modified by another request"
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
            "ERR-MOT-DUPLICATE",
            `Reason/action code '${normalizedCode}' already exists for this tenant`
          );
        }
        changedFields.push("code");
      }
    }

    const nextCategory = body.categorie_usage ?? existing.categorie_usage;
    const isRecoveryAction = nextCategory === "ACTION_RECOUVREMENT";
    const nextMode = isRecoveryAction
      ? (body.mode_declenchement ?? existing.mode_declenchement)
      : "MANUEL";
    const nextDelai = isRecoveryAction
      ? body.delai_apres_echeance_j !== undefined
        ? body.delai_apres_echeance_j
        : existing.delai_apres_echeance_j
      : null;
    const nextOrdre = isRecoveryAction
      ? body.ordre_escalade !== undefined
        ? body.ordre_escalade
        : existing.ordre_escalade
      : null;
    const nextModele = isRecoveryAction
      ? body.modele_message_code !== undefined
        ? body.modele_message_code?.trim() || null
        : existing.modele_message_code
      : null;

    await this.validateRecoveryRules(ctx.tenantId, {
      categorie_usage: nextCategory,
      mode_declenchement: nextMode,
      delai_apres_echeance_j: nextDelai,
      ordre_escalade: nextOrdre,
      statut: existing.statut,
      excludeId: existing.id
    });

    if (nextCategory !== existing.categorie_usage) changedFields.push("categorie_usage");
    if (body.libelle_fr !== undefined && body.libelle_fr.trim() !== existing.libelle_fr) {
      changedFields.push("libelle_fr");
    }
    if (body.libelle_ar !== undefined && (body.libelle_ar?.trim() || null) !== existing.libelle_ar) {
      changedFields.push("libelle_ar");
    }
    if (nextMode !== existing.mode_declenchement) changedFields.push("mode_declenchement");
    if (nextDelai !== existing.delai_apres_echeance_j) changedFields.push("delai_apres_echeance_j");
    if (nextOrdre !== existing.ordre_escalade) changedFields.push("ordre_escalade");
    if (nextModele !== existing.modele_message_code) changedFields.push("modele_message_code");

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
      categorie_usage: nextCategory,
      ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
      ...(body.libelle_ar !== undefined ? { libelle_ar: body.libelle_ar?.trim() || null } : {}),
      mode_declenchement: nextMode,
      delai_apres_echeance_j: nextDelai,
      ordre_escalade: nextOrdre,
      modele_message_code: nextModele,
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Reason or dunning action was modified by another request"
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
          entity_type: "REASON_ACTION",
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
    ctx: ReasonActionActorContext,
    id: string,
    body: UpdateReasonActionStatusBody
  ): Promise<ReasonActionDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Reason or dunning action not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Reason or dunning action was modified by another request"
      );
    }

    if (body.statut === "ACTIF" && existing.statut !== "ACTIF") {
      await this.validateRecoveryRules(ctx.tenantId, {
        categorie_usage: existing.categorie_usage,
        mode_declenchement: existing.mode_declenchement,
        delai_apres_echeance_j: existing.delai_apres_echeance_j,
        ordre_escalade: existing.ordre_escalade,
        statut: "ACTIF",
        excludeId: existing.id
      });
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
        "Reason or dunning action was modified by another request"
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
          entity_type: "REASON_ACTION",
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
