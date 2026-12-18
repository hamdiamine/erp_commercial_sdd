import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  CustomerCategoriesRepository,
  CustomerCategoryRecord,
  ScenarioRelanceSummary
} from "./customer-categories.repository.js";
import type {
  CreateCustomerCategoryBody,
  ListCustomerCategoriesQuery,
  UpdateCustomerCategoryBody,
  UpdateCustomerCategoryStatusBody
} from "./customer-categories.schema.js";

export interface CustomerCategoryActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface CustomerCategoryDto {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  niveau_risque: "SOLVABLE" | "MOYENNEMENT_SOLVABLE" | "A_RISQUE" | "PONCTUEL";
  encours_defaut_tnd: string;
  remise_max_pct: string | null;
  delai_alerte_contentieux_j: number;
  blocage_auto_impaye: boolean;
  scenario_relance_id: string | null;
  scenario_relance: ScenarioRelanceSummary | null;
  statut: "ACTIF" | "INACTIF";
  version_lock: number;
}

function toDto(record: CustomerCategoryRecord): CustomerCategoryDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    niveau_risque: record.niveau_risque,
    encours_defaut_tnd: record.encours_defaut_tnd,
    remise_max_pct: record.remise_max_pct,
    delai_alerte_contentieux_j: record.delai_alerte_contentieux_j,
    blocage_auto_impaye: record.blocage_auto_impaye,
    scenario_relance_id: record.scenario_relance_id,
    scenario_relance: record.scenario_relance,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

export class CustomerCategoriesService {
  constructor(
    private readonly repository: CustomerCategoriesRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: CustomerCategoryActorContext,
    query: ListCustomerCategoriesQuery = {}
  ): Promise<CustomerCategoryDto[]> {
    const search = query.search ?? query.q;
    const rows = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(search ? { search } : {}),
      ...(query.niveau_risque ? { niveau_risque: query.niveau_risque } : {}),
      ...(query.statut ? { statut: query.statut } : {})
    });
    return rows.map(toDto);
  }

  async getById(ctx: CustomerCategoryActorContext, id: string): Promise<CustomerCategoryDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Customer category not found");
    }
    return toDto(record);
  }

  private async validateScenarioRelance(tenantId: string, scenarioId: string): Promise<void> {
    const reason = await this.repository.findReasonActionByIdAndTenant(tenantId, scenarioId);
    if (!reason) {
      throw new AppError(404, "NOT_FOUND", "Dunning action scenario not found");
    }
    if (reason.categorie_usage !== "ACTION_RECOUVREMENT") {
      throw new AppError(
        400,
        "ERR-CATCLI-INVALID-SCENARIO",
        "scenario_relance_id must reference a reason/action with categorie_usage = ACTION_RECOUVREMENT"
      );
    }
  }

  async create(
    ctx: CustomerCategoryActorContext,
    body: CreateCustomerCategoryBody
  ): Promise<CustomerCategoryDto> {
    const normalizedCode = body.code.trim().toUpperCase();
    const existing = await this.repository.findByCodeAndTenant(ctx.tenantId, normalizedCode);
    if (existing) {
      throw new AppError(
        409,
        "ERR-CATCLI-001",
        `Customer category code "${normalizedCode}" already exists`
      );
    }

    const scenarioRelanceId = body.scenario_relance_id ?? null;
    if (scenarioRelanceId) {
      await this.validateScenarioRelance(ctx.tenantId, scenarioRelanceId);
    }

    const remiseMaxPct = body.remise_max_pct === undefined ? "10.00" : body.remise_max_pct;

    const created = await this.repository.create(ctx.tenantId, {
      code: normalizedCode,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: body.libelle_ar !== undefined && body.libelle_ar !== null
        ? body.libelle_ar.trim() || null
        : null,
      niveau_risque: body.niveau_risque,
      encours_defaut_tnd: body.encours_defaut_tnd,
      remise_max_pct: remiseMaxPct,
      delai_alerte_contentieux_j: body.delai_alerte_contentieux_j,
      blocage_auto_impaye: body.blocage_auto_impaye,
      scenario_relance_id: scenarioRelanceId,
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
        entity_type: "CUSTOMER_CATEGORY",
        entity_id: created.id,
        code: created.code,
        summary: {
          libelle_fr: created.libelle_fr,
          niveau_risque: created.niveau_risque,
          encours_defaut_tnd: created.encours_defaut_tnd
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: CustomerCategoryActorContext,
    id: string,
    body: UpdateCustomerCategoryBody
  ): Promise<CustomerCategoryDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Customer category not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Customer category was modified by another request"
      );
    }

    let nextCode: string | undefined;
    if (body.code !== undefined) {
      nextCode = body.code.trim().toUpperCase();
      if (nextCode !== existing.code) {
        const duplicate = await this.repository.findByCodeAndTenant(ctx.tenantId, nextCode);
        if (duplicate && duplicate.id !== existing.id) {
          throw new AppError(
            409,
            "ERR-CATCLI-001",
            `Customer category code "${nextCode}" already exists`
          );
        }
      }
    }

    if (body.scenario_relance_id !== undefined && body.scenario_relance_id !== null) {
      await this.validateScenarioRelance(ctx.tenantId, body.scenario_relance_id);
    }

    const changedFields: string[] = [];
    if (nextCode !== undefined && nextCode !== existing.code) changedFields.push("code");
    if (body.libelle_fr !== undefined && body.libelle_fr.trim() !== existing.libelle_fr) {
      changedFields.push("libelle_fr");
    }
    const normalizedAr =
      body.libelle_ar === undefined
        ? undefined
        : body.libelle_ar === null
          ? null
          : body.libelle_ar.trim() || null;
    if (normalizedAr !== undefined && normalizedAr !== existing.libelle_ar) {
      changedFields.push("libelle_ar");
    }
    if (body.niveau_risque !== undefined && body.niveau_risque !== existing.niveau_risque) {
      changedFields.push("niveau_risque");
    }
    if (
      body.encours_defaut_tnd !== undefined &&
      body.encours_defaut_tnd !== existing.encours_defaut_tnd
    ) {
      changedFields.push("encours_defaut_tnd");
    }
    if (body.remise_max_pct !== undefined && body.remise_max_pct !== existing.remise_max_pct) {
      changedFields.push("remise_max_pct");
    }
    if (
      body.delai_alerte_contentieux_j !== undefined &&
      body.delai_alerte_contentieux_j !== existing.delai_alerte_contentieux_j
    ) {
      changedFields.push("delai_alerte_contentieux_j");
    }
    if (
      body.blocage_auto_impaye !== undefined &&
      body.blocage_auto_impaye !== existing.blocage_auto_impaye
    ) {
      changedFields.push("blocage_auto_impaye");
    }
    if (
      body.scenario_relance_id !== undefined &&
      body.scenario_relance_id !== existing.scenario_relance_id
    ) {
      changedFields.push("scenario_relance_id");
    }

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(nextCode !== undefined ? { code: nextCode } : {}),
      ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
      ...(normalizedAr !== undefined ? { libelle_ar: normalizedAr } : {}),
      ...(body.niveau_risque !== undefined ? { niveau_risque: body.niveau_risque } : {}),
      ...(body.encours_defaut_tnd !== undefined
        ? { encours_defaut_tnd: body.encours_defaut_tnd }
        : {}),
      ...(body.remise_max_pct !== undefined ? { remise_max_pct: body.remise_max_pct } : {}),
      ...(body.delai_alerte_contentieux_j !== undefined
        ? { delai_alerte_contentieux_j: body.delai_alerte_contentieux_j }
        : {}),
      ...(body.blocage_auto_impaye !== undefined
        ? { blocage_auto_impaye: body.blocage_auto_impaye }
        : {}),
      ...(body.scenario_relance_id !== undefined
        ? { scenario_relance_id: body.scenario_relance_id }
        : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Customer category was modified by another request"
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
          entity_type: "CUSTOMER_CATEGORY",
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
    ctx: CustomerCategoryActorContext,
    id: string,
    body: UpdateCustomerCategoryStatusBody
  ): Promise<CustomerCategoryDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Customer category not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Customer category was modified by another request"
      );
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
        "Customer category was modified by another request"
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
          entity_type: "CUSTOMER_CATEGORY",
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
