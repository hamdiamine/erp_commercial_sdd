import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import {
  evaluatePenaltyExpression,
  parsePenaltyExpression,
  type PenaltyEvaluationResult
} from "../../lib/penalty-ast.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import type {
  PenaltyFormulaRecord,
  PenaltyFormulasRepository
} from "./penalty-formulas.repository.js";
import type {
  CreatePenaltyFormulaBody,
  ListPenaltyFormulasQuery,
  SimulatePenaltyFormulaBody,
  UpdatePenaltyFormulaBody,
  UpdatePenaltyFormulaStatusBody
} from "./penalty-formulas.schema.js";

export interface PenaltyFormulaDto {
  id: string;
  tenant_id: string;
  code: string;
  intitule: string;
  expression: string;
  taux_fixe_pct: string;
  plafond_pct: string;
  jours_franchise: number;
  modifiable_facture: boolean;
  statut: "ACTIF" | "INACTIF";
  created_at: string;
  updated_at: string;
  version_lock: number;
}

function toDto(record: PenaltyFormulaRecord): PenaltyFormulaDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    intitule: record.intitule,
    expression: record.expression,
    taux_fixe_pct: record.taux_fixe_pct,
    plafond_pct: record.plafond_pct,
    jours_franchise: record.jours_franchise,
    modifiable_facture: record.modifiable_facture,
    statut: record.statut,
    created_at: record.created_at.toISOString(),
    updated_at: record.updated_at.toISOString(),
    version_lock: record.version_lock
  };
}

export class PenaltyFormulasService {
  constructor(
    private readonly repository: PenaltyFormulasRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: TenantContext,
    query: ListPenaltyFormulasQuery
  ): Promise<PenaltyFormulaDto[]> {
    const search = query.q ?? query.search;
    const rows = await this.repository.list(ctx.tenantId, {
      search,
      statut: query.statut
    });
    return rows.map(toDto);
  }

  async getById(ctx: TenantContext, id: string): Promise<PenaltyFormulaDto> {
    const row = await this.repository.findById(ctx.tenantId, id);
    if (!row) {
      throw new AppError(404, "NOT_FOUND", "Formule de pénalité introuvable");
    }
    return toDto(row);
  }

  async create(
    ctx: TenantContext,
    body: CreatePenaltyFormulaBody
  ): Promise<PenaltyFormulaDto> {
    // 1. Validate AST syntax & strict whitelist BEFORE any persistence
    parsePenaltyExpression(body.expression);

    // 2. Check normalized code uniqueness within tenant
    const normalizedCode = body.code.trim().toUpperCase();
    const existing = await this.repository.findByCode(ctx.tenantId, normalizedCode);
    if (existing) {
      throw new AppError(
        409,
        "ERR-PEN-DUPLICATE",
        `Une formule de pénalité avec le code "${normalizedCode}" existe déjà`
      );
    }

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      code: normalizedCode,
      intitule: body.intitule.trim(),
      expression: body.expression.trim(),
      taux_fixe_pct: body.taux_fixe_pct.toFixed(4),
      plafond_pct: body.plafond_pct.toFixed(2),
      jours_franchise: body.jours_franchise,
      modifiable_facture: body.modifiable_facture,
      created_by: ctx.userId,
      updated_by: ctx.userId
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
        entity_type: "PENALTY_FORMULA",
        entity_id: created.id,
        code: created.code,
        summary: {
          intitule: created.intitule,
          expression: created.expression
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: TenantContext,
    id: string,
    body: UpdatePenaltyFormulaBody
  ): Promise<PenaltyFormulaDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Formule de pénalité introuvable");
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Conflit de version optimiste sur la formule de pénalité"
      );
    }

    if (body.expression !== undefined) {
      parsePenaltyExpression(body.expression);
    }

    const changedFields: string[] = [];
    if (body.intitule !== undefined && body.intitule.trim() !== existing.intitule) {
      changedFields.push("intitule");
    }
    if (body.expression !== undefined && body.expression.trim() !== existing.expression) {
      changedFields.push("expression");
    }
    if (
      body.taux_fixe_pct !== undefined &&
      body.taux_fixe_pct.toFixed(4) !== existing.taux_fixe_pct
    ) {
      changedFields.push("taux_fixe_pct");
    }
    if (body.plafond_pct !== undefined && body.plafond_pct.toFixed(2) !== existing.plafond_pct) {
      changedFields.push("plafond_pct");
    }
    if (body.jours_franchise !== undefined && body.jours_franchise !== existing.jours_franchise) {
      changedFields.push("jours_franchise");
    }
    if (
      body.modifiable_facture !== undefined &&
      body.modifiable_facture !== existing.modifiable_facture
    ) {
      changedFields.push("modifiable_facture");
    }

    const updated = await this.repository.update(ctx.tenantId, id, {
      intitule: body.intitule?.trim(),
      expression: body.expression?.trim(),
      taux_fixe_pct:
        body.taux_fixe_pct !== undefined ? body.taux_fixe_pct.toFixed(4) : undefined,
      plafond_pct: body.plafond_pct !== undefined ? body.plafond_pct.toFixed(2) : undefined,
      jours_franchise: body.jours_franchise,
      modifiable_facture: body.modifiable_facture,
      updated_by: ctx.userId
    });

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
          entity_type: "PENALTY_FORMULA",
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
    ctx: TenantContext,
    id: string,
    body: UpdatePenaltyFormulaStatusBody
  ): Promise<PenaltyFormulaDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Formule de pénalité introuvable");
    }

    if (existing.statut === body.statut) {
      return toDto(existing);
    }

    const updated = await this.repository.updateStatus(
      ctx.tenantId,
      id,
      body.statut,
      ctx.userId
    );

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.status_changed",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "PENALTY_FORMULA",
        entity_id: updated.id,
        code: updated.code,
        previous_status: existing.statut,
        new_status: updated.statut
      }
    });

    return toDto(updated);
  }

  simulate(body: SimulatePenaltyFormulaBody): PenaltyEvaluationResult {
    return evaluatePenaltyExpression({
      expression: body.expression,
      montantHtTnd: body.montant_ht_tnd,
      montantTtcTnd: body.montant_ttc_tnd,
      nbJoursRetard: body.nb_jours_retard,
      tauxFixePct: body.taux_fixe_pct,
      plafondPct: body.plafond_pct,
      joursFranchise: body.jours_franchise
    });
  }
}
