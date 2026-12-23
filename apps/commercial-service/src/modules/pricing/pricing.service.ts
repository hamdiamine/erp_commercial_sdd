import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  PricingDetailRecord,
  PricingPeriodRecord,
  PricingRecord,
  PricingRepository
} from "./pricing.repository.js";
import type {
  AvailablePricingArticlesQuery,
  CreatePricingBody,
  ListPricingQuery,
  OpenPricingPeriodBody,
  UpdatePricingStatusBody
} from "./pricing.schema.js";

export interface PricingActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface PricingPeriodDto {
  id: string;
  tenant_id: string;
  tarification_id: string;
  tva_id: string;
  tva: {
    id: string;
    tenant_id: string;
    code: string;
    taux: string;
    libelle: string;
    libelle_ar: string | null;
    statut: "ACTIF" | "INACTIF";
    version_lock: number;
  };
  prix_unitaire_ht: string;
  date_debut: string;
  date_fin: string | null;
  version_lock: number;
}

export interface PricingDto {
  id: string;
  tenant_id: string;
  article_id: string;
  secteur_zone_id: string | null;
  categorie_client_id: string | null;
  statut: "ACTIF" | "INACTIF";
  version_lock: number;
  article: {
    id: string;
    code: string;
    designation_fr: string;
    designation_ar: string | null;
    type_entite_indexation_id: string | null;
    famille_id: string;
    tva_defaut_id: string;
  };
  secteur_zone: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
    type_entite_id: string;
  } | null;
  categorie_client: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  current_period: PricingPeriodDto | null;
}

export interface PricingDetailDto extends PricingDto {
  periods: PricingPeriodDto[];
}

export interface AvailablePricingArticleDto {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  type_entite_indexation_id: string | null;
  famille_id: string;
  tva_defaut_id: string;
}

/**
 * Calcule la date calendaire exacte J-1 au format YYYY-MM-DD en UTC pur
 * (sans aucun décalage de fuseau horaire, gère changements de mois, d'année et années bissextiles).
 */
export function subtractOneCalendarDay(isoDate: string): string {
  const [yearStr, monthStr, dayStr] = isoDate.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const utc = new Date(Date.UTC(year, month - 1, day - 1));
  const y = String(utc.getUTCFullYear()).padStart(4, "0");
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toPeriodDto(record: PricingPeriodRecord): PricingPeriodDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    tarification_id: record.tarification_id,
    tva_id: record.tva_id,
    tva: record.tva,
    prix_unitaire_ht: record.prix_unitaire_ht,
    date_debut: record.date_debut,
    date_fin: record.date_fin,
    version_lock: record.version_lock
  };
}

function toPricingDto(record: PricingRecord): PricingDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    article_id: record.article_id,
    secteur_zone_id: record.secteur_zone_id,
    categorie_client_id: record.categorie_client_id,
    statut: record.statut,
    version_lock: record.version_lock,
    article: {
      id: record.article.id,
      code: record.article.code,
      designation_fr: record.article.designation_fr,
      designation_ar: record.article.designation_ar,
      type_entite_indexation_id: record.article.type_entite_indexation_id,
      famille_id: record.article.famille_id,
      tva_defaut_id: record.article.tva_defaut_id
    },
    secteur_zone: record.secteur_zone
      ? {
          id: record.secteur_zone.id,
          code: record.secteur_zone.code,
          libelle_fr: record.secteur_zone.libelle_fr,
          libelle_ar: record.secteur_zone.libelle_ar,
          type_entite_id: record.secteur_zone.type_entite_id
        }
      : null,
    categorie_client: record.categorie_client
      ? {
          id: record.categorie_client.id,
          code: record.categorie_client.code,
          libelle_fr: record.categorie_client.libelle_fr,
          libelle_ar: record.categorie_client.libelle_ar
        }
      : null,
    current_period: record.current_period ? toPeriodDto(record.current_period) : null
  };
}

function toPricingDetailDto(record: PricingDetailRecord): PricingDetailDto {
  return {
    ...toPricingDto(record),
    periods: record.periods.map(toPeriodDto)
  };
}

function buildPricingAuditCode(articleCode: string, sectorCode?: string | null): string {
  return sectorCode ? `${articleCode}:${sectorCode}` : `${articleCode}:GLOBAL`;
}

export class PricingService {
  constructor(
    private readonly repository: PricingRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(ctx: PricingActorContext, query: ListPricingQuery = {}): Promise<PricingDto[]> {
    const articleId = query.articleId ?? query.article_id;
    const secteurZoneId = query.secteurZoneId ?? query.secteur_zone_id;
    const categorieClientId = query.categorieClientId ?? query.categorie_client_id;

    const rows = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(articleId ? { article_id: articleId } : {}),
      ...(secteurZoneId ? { secteur_zone_id: secteurZoneId } : {}),
      ...(categorieClientId ? { categorie_client_id: categorieClientId } : {}),
      ...(query.statut ? { statut: query.statut } : {})
    });

    return rows.map(toPricingDto);
  }

  async listAvailableArticles(
    ctx: PricingActorContext,
    query: AvailablePricingArticlesQuery = {}
  ): Promise<AvailablePricingArticleDto[]> {
    const rows = await this.repository.findAvailableArticles(ctx.tenantId, {
      ...(query.q ? { q: query.q } : {}),
      categorie_client_id: query.categorieClientId ?? null,
      secteur_zone_id: query.entiteIndexationId ?? null
    });

    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      designation_fr: row.designation_fr,
      designation_ar: row.designation_ar,
      type_entite_indexation_id: row.type_entite_indexation_id,
      famille_id: row.famille_id,
      tva_defaut_id: row.tva_defaut_id
    }));
  }

  async getById(ctx: PricingActorContext, id: string): Promise<PricingDetailDto> {
    const detail = await this.repository.findByIdWithPeriods(ctx.tenantId, id);
    if (!detail) {
      throw new AppError(404, "NOT_FOUND", "Pricing record not found");
    }
    return toPricingDetailDto(detail);
  }

  async listPeriods(ctx: PricingActorContext, pricingId: string): Promise<PricingPeriodDto[]> {
    const existing = await this.repository.findByIdWithPeriods(ctx.tenantId, pricingId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Pricing record not found");
    }
    const periods = await this.repository.findPeriodsByPricingId(ctx.tenantId, pricingId);
    return periods.map(toPeriodDto);
  }

  async create(ctx: PricingActorContext, body: CreatePricingBody): Promise<PricingDto> {
    const secteurZoneId = body.secteur_zone_id ?? null;
    const categorieClientId = body.categorie_client_id ?? null;

    // 1. Validate article exists in same tenant
    const article = await this.repository.findArticleByIdAndTenant(ctx.tenantId, body.article_id);
    if (!article) {
      throw new AppError(404, "NOT_FOUND", "Article not found");
    }

    // 2. Validate entity indexation coherence
    if (secteurZoneId !== null) {
      if (article.type_entite_indexation_id === null) {
        throw new AppError(
          400,
          "ERR-TAR-INDEX-ENTITY-MISMATCH",
          "Article is configured for global pricing (not indexed by entity)"
        );
      }

      const sector = await this.repository.findSectorByIdAndTenant(ctx.tenantId, secteurZoneId);
      if (!sector) {
        throw new AppError(404, "NOT_FOUND", "Sector / entity not found");
      }

      if (sector.type_entite_id !== article.type_entite_indexation_id) {
        throw new AppError(
          400,
          "ERR-TAR-INDEX-ENTITY-MISMATCH",
          "Sector entity type does not match the article indexation entity type"
        );
      }
    }

    // 2b. Validate customer category if provided (same tenant & active)
    if (categorieClientId !== null) {
      const category = await this.repository.findCustomerCategoryByIdAndTenant(
        ctx.tenantId,
        categorieClientId
      );
      if (!category) {
        throw new AppError(404, "NOT_FOUND", "Customer category not found");
      }
      if (category.statut !== "ACTIF") {
        throw new AppError(400, "ERR-CLI-INVALID-CATEGORY", "Customer category must be active");
      }
    }

    // 3. Validate VAT rate exists and is active in same tenant
    const vat = await this.repository.findVatByIdAndTenant(ctx.tenantId, body.tva_id);
    if (!vat) {
      throw new AppError(404, "NOT_FOUND", "VAT rate not found");
    }
    if (vat.statut !== "ACTIF") {
      throw new AppError(400, "ERR-FAM-INVALID-TVA", "VAT rate must be active");
    }

    // 4. Enforce uniqueness on (tenant_id, article_id, secteur_zone_id, categorie_client_id)
    const duplicate = await this.repository.findByAxesInTenant(
      ctx.tenantId,
      body.article_id,
      secteurZoneId,
      categorieClientId
    );
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-TAR-DUPLICATE",
        "A pricing record already exists for this combination of article, entity and customer category"
      );
    }

    // 5. Create header + initial open period atomically
    const created = await this.repository.createWithInitialPeriod(ctx.tenantId, {
      article_id: body.article_id,
      secteur_zone_id: secteurZoneId,
      categorie_client_id: categorieClientId,
      tva_id: body.tva_id,
      prix_unitaire_ht: body.prix_unitaire_ht,
      date_debut: body.date_debut,
      created_by: ctx.userId
    });

    const auditCode = buildPricingAuditCode(created.article.code, created.secteur_zone?.code);

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.created",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        entity_type: "PRICING",
        entity_id: created.id,
        code: auditCode,
        summary: {
          article_id: created.article_id,
          secteur_zone_id: created.secteur_zone_id,
          categorie_client_id: created.categorie_client_id,
          prix_unitaire_ht: body.prix_unitaire_ht,
          date_debut: body.date_debut
        }
      }
    });

    if (created.current_period) {
      await this.eventPublisher.publish({
        event_id: crypto.randomUUID(),
        event_type: "commercial.referential.pricing_period_opened",
        event_version: 1,
        timestamp: new Date().toISOString(),
        tenant_id: ctx.tenantId,
        user_id: ctx.userId,
        correlation_id: ctx.correlationId,
        payload: {
          tarification_id: created.id,
          article_id: created.article_id,
          new_period_id: created.current_period.id,
          previous_period_id: null,
          previous_period_closed_at: null,
          new_date_debut: created.current_period.date_debut,
          prix_unitaire_ht: created.current_period.prix_unitaire_ht,
          tva_id: created.current_period.tva_id,
          taux_tva: created.current_period.tva.taux
        }
      });
    }

    return toPricingDto(created);
  }

  async openPeriod(
    ctx: PricingActorContext,
    pricingId: string,
    body: OpenPricingPeriodBody
  ): Promise<PricingPeriodDto> {
    const existing = await this.repository.findByIdWithPeriods(ctx.tenantId, pricingId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Pricing record not found");
    }

    const vat = await this.repository.findVatByIdAndTenant(ctx.tenantId, body.tva_id);
    if (!vat) {
      throw new AppError(404, "NOT_FOUND", "VAT rate not found");
    }
    if (vat.statut !== "ACTIF") {
      throw new AppError(400, "ERR-FAM-INVALID-TVA", "VAT rate must be active");
    }

    if (existing.current_period && body.date_debut <= existing.current_period.date_debut) {
      throw new AppError(
        400,
        "ERR-TAR-DATE-INVALID",
        `New period start date (${body.date_debut}) must be strictly after current open period start date (${existing.current_period.date_debut})`
      );
    }

    const closedAt = subtractOneCalendarDay(body.date_debut);

    const result = await this.repository.openNewPeriod(ctx.tenantId, pricingId, {
      tva_id: body.tva_id,
      prix_unitaire_ht: body.prix_unitaire_ht,
      date_debut: body.date_debut,
      previous_period_closed_at: closedAt,
      created_by: ctx.userId
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.pricing_period_opened",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        tarification_id: existing.id,
        article_id: existing.article_id,
        new_period_id: result.new_period.id,
        previous_period_id: result.previous_period_id,
        previous_period_closed_at: result.previous_period_closed_at,
        new_date_debut: result.new_period.date_debut,
        prix_unitaire_ht: result.new_period.prix_unitaire_ht,
        tva_id: result.new_period.tva_id,
        taux_tva: result.new_period.tva.taux
      }
    });

    return toPeriodDto(result.new_period);
  }

  async updateStatus(
    ctx: PricingActorContext,
    id: string,
    body: UpdatePricingStatusBody
  ): Promise<PricingDto> {
    const existing = await this.repository.findByIdWithPeriods(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Pricing record not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Pricing record was modified by another request"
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
        "Pricing record was modified by another request"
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
          entity_type: "PRICING",
          entity_id: updated.id,
          code: buildPricingAuditCode(updated.article.code, updated.secteur_zone?.code),
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toPricingDto(updated);
  }
}
