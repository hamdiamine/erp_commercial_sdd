import crypto from "node:crypto";
import type { PriceListScope, PriceListStatus } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import { formatMillimesToTndString } from "../../lib/penalty-ast.js";
import type { TenantContext } from "../../middlewares/tenantContext.js";
import type {
  PriceListLineRecord,
  PriceListLineWriteData,
  PriceListRecord,
  PriceListsRepository
} from "./price-lists.repository.js";
import type {
  CreatePriceListBody,
  DuplicatePriceListBody,
  ListPriceListsQuery,
  PriceListLineInput,
  ResolvePriceBody,
  UpdatePriceListBody
} from "./price-lists.schema.js";

export interface PriceListLineDto {
  id: string;
  article_id: string;
  qte_min: string;
  qte_max: string;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
  article?: {
    id: string;
    code: string;
    designation_fr: string;
    designation_ar: string | null;
  };
}

export interface PriceListDto {
  id: string;
  tenant_id: string;
  code: string;
  intitule: string;
  portee: PriceListScope;
  client_id: string | null;
  categorie_client_id: string | null;
  devis_origine_id: string | null;
  devise: string;
  date_debut: string;
  date_fin: string;
  statut: PriceListStatus;
  client?: {
    id: string;
    code_client: string;
    raison_sociale: string;
  } | null;
  categorie_client?: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  lignes: PriceListLineDto[];
  created_at: string;
  updated_at: string;
  version_lock: number;
}

export interface ResolvePriceDto {
  source: "CLIENT" | "CONTRAT" | "CATEGORIE_CLIENT" | "GLOBAL" | "ARTICLE_STANDARD";
  price_list_id: string | null;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
}

function formatDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseIsoDateUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

/**
 * Parses a decimal string with up to `decimals` fractional digits into an exact BigInt scaled by 10^decimals.
 */
function decimalStringToScaledBigInt(raw: string, decimals: number): bigint {
  const trimmed = raw.trim();
  const [intPart = "0", fracPart = ""] = trimmed.split(".");
  const paddedFrac = fracPart.slice(0, decimals).padEnd(decimals, "0");
  return BigInt(`${intPart}${paddedFrac}`);
}

/**
 * Applies a percentage revision to a price in millimes with exact BigInt Half-Up rounding.
 * Example: 100.000 TND (100000m) with +5.25% -> 100000 * 10525 / 10000 = 105250m -> "105.250".
 */
export function applyRevisionPctHalfUp(prixHtTnd: string, revisionPct: number): string {
  const baseMillimes = decimalStringToScaledBigInt(prixHtTnd, 3);
  // Express revisionPct in basis points of 10^-4 (exact up to 4 decimals)
  const factorScaled = BigInt(Math.round((100 + revisionPct) * 10000));
  if (factorScaled <= 0n) {
    return "0.000";
  }
  const denom = 1_000_000n; // 100 * 10000
  const numerator = baseMillimes * factorScaled;
  const quotient = numerator / denom;
  const remainder = numerator % denom;
  const rounded = remainder * 2n >= denom ? quotient + 1n : quotient;
  return formatMillimesToTndString(rounded < 0n ? 0n : rounded);
}

/**
 * Validates every line's numeric constraints and checks that no two closed intervals
 * [qte_min, qte_max] overlap for the same article_id (O(n log n) per article).
 * Throws AppError(400, "ERR-TAR-001") on any overlap.
 */
export function validatePriceListLinesAndNoOverlap(
  lines: readonly PriceListLineWriteData[]
): void {
  const intervalsByArticle = new Map<
    string,
    Array<{ qteMin: bigint; qteMax: bigint; rawMin: string; rawMax: string }>
  >();

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx]!;
    const qteMin = decimalStringToScaledBigInt(line.qte_min, 3);
    const qteMax = decimalStringToScaledBigInt(line.qte_max, 3);
    const prixHt = decimalStringToScaledBigInt(line.prix_unitaire_ht, 3);
    const remiseBp = decimalStringToScaledBigInt(line.taux_remise_pct, 2);

    if (qteMin <= 0n) {
      throw new AppError(
        400,
        "ERR-TAR-LINE-INVALID",
        `La quantité minimale doit être strictement positive (ligne ${String(idx + 1)})`
      );
    }
    if (qteMax < qteMin) {
      throw new AppError(
        400,
        "ERR-TAR-LINE-INVALID",
        `La quantité maximale doit être supérieure ou égale à la quantité minimale (ligne ${String(idx + 1)})`
      );
    }
    if (prixHt < 0n) {
      throw new AppError(
        400,
        "ERR-TAR-LINE-INVALID",
        `Le prix unitaire HT doit être positif ou nul (ligne ${String(idx + 1)})`
      );
    }
    if (remiseBp < 0n || remiseBp > 10000n) {
      throw new AppError(
        400,
        "ERR-TAR-LINE-INVALID",
        `Le taux de remise doit être compris entre 0 et 100 % (ligne ${String(idx + 1)})`
      );
    }

    const list = intervalsByArticle.get(line.article_id) ?? [];
    list.push({
      qteMin,
      qteMax,
      rawMin: line.qte_min,
      rawMax: line.qte_max
    });
    intervalsByArticle.set(line.article_id, list);
  }

  for (const [articleId, intervals] of intervalsByArticle.entries()) {
    intervals.sort((a, b) => {
      if (a.qteMin !== b.qteMin) return a.qteMin < b.qteMin ? -1 : 1;
      if (a.qteMax !== b.qteMax) return a.qteMax < b.qteMax ? -1 : 1;
      return 0;
    });

    for (let i = 1; i < intervals.length; i += 1) {
      const prev = intervals[i - 1]!;
      const curr = intervals[i]!;
      if (curr.qteMin <= prev.qteMax) {
        throw new AppError(
          400,
          "ERR-TAR-001",
          `Chevauchement de paliers détecté pour l'article ${articleId} : [${prev.rawMin}..${prev.rawMax}] et [${curr.rawMin}..${curr.rawMax}]`,
          [
            {
              field: "lignes",
              reason: `Chevauchement sur l'article ${articleId} : [${prev.rawMin}, ${prev.rawMax}] chevauche [${curr.rawMin}, ${curr.rawMax}]`
            }
          ]
        );
      }
    }
  }
}

function toLineDto(line: PriceListLineRecord): PriceListLineDto {
  return {
    id: line.id,
    article_id: line.article_id,
    qte_min: line.qte_min,
    qte_max: line.qte_max,
    prix_unitaire_ht: line.prix_unitaire_ht,
    taux_remise_pct: line.taux_remise_pct,
    ...(line.article ? { article: line.article } : {})
  };
}

function toDto(record: PriceListRecord): PriceListDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    intitule: record.intitule,
    portee: record.portee,
    client_id: record.client_id,
    categorie_client_id: record.categorie_client_id,
    devis_origine_id: record.devis_origine_id,
    devise: record.devise,
    date_debut: formatDateIso(record.date_debut),
    date_fin: formatDateIso(record.date_fin),
    statut: record.statut,
    ...(record.client !== undefined ? { client: record.client } : {}),
    ...(record.categorie_client !== undefined
      ? { categorie_client: record.categorie_client }
      : {}),
    lignes: record.lignes.map(toLineDto),
    created_at: record.created_at.toISOString(),
    updated_at: record.updated_at.toISOString(),
    version_lock: record.version_lock
  };
}

function normalizeLineInputs(lines: readonly PriceListLineInput[]): PriceListLineWriteData[] {
  return lines.map((line) => ({
    article_id: line.article_id,
    qte_min: line.qte_min,
    qte_max: line.qte_max,
    prix_unitaire_ht: line.prix_unitaire_ht,
    taux_remise_pct: line.taux_remise_pct
  }));
}

export class PriceListsService {
  constructor(
    private readonly repository: PriceListsRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  private async validateScopeAndTargets(
    tenantId: string,
    portee: PriceListScope,
    clientId: string | null,
    categorieClientId: string | null
  ): Promise<void> {
    if (portee === "GLOBAL") {
      if (clientId !== null || categorieClientId !== null) {
        throw new AppError(
          400,
          "ERR-TAR-SCOPE-MISMATCH",
          "Une fiche tarif GLOBAL ne doit pas cibler de client ni de catégorie client"
        );
      }
      return;
    }

    if (portee === "CATEGORIE_CLIENT") {
      if (categorieClientId === null || clientId !== null) {
        throw new AppError(
          400,
          "ERR-TAR-SCOPE-MISMATCH",
          "Une fiche tarif CATEGORIE_CLIENT exige categorie_client_id et aucun client_id"
        );
      }
      const exists = await this.repository.customerCategoryExists(tenantId, categorieClientId);
      if (!exists) {
        throw new AppError(404, "NOT_FOUND", "Catégorie client introuvable");
      }
      return;
    }

    // CLIENT or CONTRAT
    if (clientId === null || categorieClientId !== null) {
      throw new AppError(
        400,
        "ERR-TAR-SCOPE-MISMATCH",
        `Une fiche tarif de portée ${portee} exige client_id et aucune categorie_client_id`
      );
    }
    const customer = await this.repository.findCustomer(tenantId, clientId);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }
  }

  private async validateArticlesExist(
    tenantId: string,
    lines: readonly PriceListLineWriteData[]
  ): Promise<void> {
    if (lines.length === 0) return;
    const uniqueArticleIds = [...new Set(lines.map((l) => l.article_id))];
    const existingIds = await this.repository.findExistingArticleIds(tenantId, uniqueArticleIds);
    for (const articleId of uniqueArticleIds) {
      if (!existingIds.has(articleId)) {
        throw new AppError(404, "NOT_FOUND", `Article introuvable : ${articleId}`);
      }
    }
  }

  async list(ctx: TenantContext, query: ListPriceListsQuery): Promise<PriceListDto[]> {
    const search = query.q ?? query.search;
    const clientId = query.clientId ?? query.client_id;
    const categorieClientId = query.categorieClientId ?? query.categorie_client_id;
    let validOn: Date | undefined;
    if (query.valid_on) {
      validOn = parseIsoDateUtc(query.valid_on);
    } else if (query.validOnly) {
      const todayIso = new Date().toISOString().slice(0, 10);
      validOn = parseIsoDateUtc(todayIso);
    }

    const rows = await this.repository.list(ctx.tenantId, {
      search,
      portee: query.portee,
      clientId,
      categorieClientId,
      statut: query.statut,
      validOn
    });
    return rows.map(toDto);
  }

  async getById(ctx: TenantContext, id: string): Promise<PriceListDto> {
    const row = await this.repository.findById(ctx.tenantId, id);
    if (!row) {
      throw new AppError(404, "NOT_FOUND", "Fiche tarif introuvable");
    }
    return toDto(row);
  }

  async create(ctx: TenantContext, body: CreatePriceListBody): Promise<PriceListDto> {
    if (body.date_fin < body.date_debut) {
      throw new AppError(
        400,
        "ERR-TAR-DATES-INVALID",
        "La date de fin doit être supérieure ou égale à la date de début"
      );
    }

    const normalizedCode = body.code.trim().toUpperCase();
    const existing = await this.repository.findByCode(ctx.tenantId, normalizedCode);
    if (existing) {
      throw new AppError(
        409,
        "ERR-TAR-CODE-DUPLICATE",
        `Une fiche tarif avec le code "${normalizedCode}" existe déjà`
      );
    }

    const clientId = body.client_id ?? null;
    const categorieClientId = body.categorie_client_id ?? null;
    await this.validateScopeAndTargets(ctx.tenantId, body.portee, clientId, categorieClientId);

    const lines = normalizeLineInputs(body.lignes);
    validatePriceListLinesAndNoOverlap(lines);
    await this.validateArticlesExist(ctx.tenantId, lines);

    if (body.statut === "ACTIVE" && lines.length === 0) {
      throw new AppError(
        400,
        "ERR-TAR-EMPTY",
        "Au moins une ligne tarifaire est requise pour activer une fiche tarif"
      );
    }

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      code: normalizedCode,
      intitule: body.intitule.trim(),
      portee: body.portee,
      client_id: clientId,
      categorie_client_id: categorieClientId,
      devise: body.devise,
      date_debut: parseIsoDateUtc(body.date_debut),
      date_fin: parseIsoDateUtc(body.date_fin),
      statut: body.statut,
      created_by: ctx.userId,
      updated_by: ctx.userId,
      lignes: lines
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
        entity_type: "PRICE_LIST",
        entity_id: created.id,
        code: created.code,
        summary: {
          intitule: created.intitule,
          portee: created.portee,
          statut: created.statut,
          lines_count: created.lignes.length
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: TenantContext,
    id: string,
    body: UpdatePriceListBody
  ): Promise<PriceListDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Fiche tarif introuvable");
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Conflit de version optimiste sur la fiche tarif"
      );
    }

    const nextDateDebutIso = body.date_debut ?? formatDateIso(existing.date_debut);
    const nextDateFinIso = body.date_fin ?? formatDateIso(existing.date_fin);
    if (nextDateFinIso < nextDateDebutIso) {
      throw new AppError(
        400,
        "ERR-TAR-DATES-INVALID",
        "La date de fin doit être supérieure ou égale à la date de début"
      );
    }

    const nextPortee = body.portee ?? existing.portee;
    const nextClientId = body.client_id !== undefined ? body.client_id : existing.client_id;
    const nextCategorieClientId =
      body.categorie_client_id !== undefined
        ? body.categorie_client_id
        : existing.categorie_client_id;

    await this.validateScopeAndTargets(
      ctx.tenantId,
      nextPortee,
      nextClientId,
      nextCategorieClientId
    );

    const nextLines =
      body.lignes !== undefined ? normalizeLineInputs(body.lignes) : undefined;
    if (nextLines !== undefined) {
      validatePriceListLinesAndNoOverlap(nextLines);
      await this.validateArticlesExist(ctx.tenantId, nextLines);
    }

    const nextStatus = body.statut ?? existing.statut;
    const effectiveLineCount = nextLines !== undefined ? nextLines.length : existing.lignes.length;
    if (nextStatus === "ACTIVE" && effectiveLineCount === 0) {
      throw new AppError(
        400,
        "ERR-TAR-EMPTY",
        "Au moins une ligne tarifaire est requise pour activer une fiche tarif"
      );
    }

    const changedFields: string[] = [];
    if (body.intitule !== undefined && body.intitule.trim() !== existing.intitule) {
      changedFields.push("intitule");
    }
    if (body.portee !== undefined && body.portee !== existing.portee) {
      changedFields.push("portee");
    }
    if (body.client_id !== undefined && body.client_id !== existing.client_id) {
      changedFields.push("client_id");
    }
    if (
      body.categorie_client_id !== undefined &&
      body.categorie_client_id !== existing.categorie_client_id
    ) {
      changedFields.push("categorie_client_id");
    }
    if (body.date_debut !== undefined && body.date_debut !== formatDateIso(existing.date_debut)) {
      changedFields.push("date_debut");
    }
    if (body.date_fin !== undefined && body.date_fin !== formatDateIso(existing.date_fin)) {
      changedFields.push("date_fin");
    }
    if (body.statut !== undefined && body.statut !== existing.statut) {
      changedFields.push("statut");
    }
    if (nextLines !== undefined) {
      changedFields.push("lignes");
    }

    const updated = await this.repository.update(ctx.tenantId, id, {
      intitule: body.intitule?.trim(),
      portee: body.portee,
      client_id: body.client_id,
      categorie_client_id: body.categorie_client_id,
      devise: body.devise,
      date_debut: body.date_debut ? parseIsoDateUtc(body.date_debut) : undefined,
      date_fin: body.date_fin ? parseIsoDateUtc(body.date_fin) : undefined,
      statut: body.statut,
      lignes: nextLines,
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
          entity_type: "PRICE_LIST",
          entity_id: updated.id,
          code: updated.code,
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toDto(updated);
  }

  async activate(ctx: TenantContext, id: string): Promise<PriceListDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Fiche tarif introuvable");
    }

    if (existing.lignes.length === 0) {
      throw new AppError(
        400,
        "ERR-TAR-EMPTY",
        "Au moins une ligne tarifaire est requise pour activer une fiche tarif"
      );
    }

    validatePriceListLinesAndNoOverlap(existing.lignes);

    if (existing.statut === "ACTIVE") {
      return toDto(existing);
    }

    const updated = await this.repository.updateStatus(
      ctx.tenantId,
      id,
      "ACTIVE",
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
        entity_type: "PRICE_LIST",
        entity_id: updated.id,
        code: updated.code,
        previous_status: existing.statut,
        new_status: updated.statut
      }
    });

    return toDto(updated);
  }

  async archive(ctx: TenantContext, id: string): Promise<PriceListDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Fiche tarif introuvable");
    }

    if (existing.statut === "ARCHIVEE") {
      return toDto(existing);
    }

    const updated = await this.repository.updateStatus(
      ctx.tenantId,
      id,
      "ARCHIVEE",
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
        entity_type: "PRICE_LIST",
        entity_id: updated.id,
        code: updated.code,
        previous_status: existing.statut,
        new_status: updated.statut
      }
    });

    return toDto(updated);
  }

  async duplicate(
    ctx: TenantContext,
    id: string,
    body: DuplicatePriceListBody
  ): Promise<PriceListDto> {
    const source = await this.repository.findById(ctx.tenantId, id);
    if (!source) {
      throw new AppError(404, "NOT_FOUND", "Fiche tarif source introuvable");
    }

    if (body.date_fin < body.date_debut) {
      throw new AppError(
        400,
        "ERR-TAR-DATES-INVALID",
        "La date de fin doit être supérieure ou égale à la date de début"
      );
    }

    const normalizedCode = body.code.trim().toUpperCase();
    const existingWithCode = await this.repository.findByCode(ctx.tenantId, normalizedCode);
    if (existingWithCode) {
      throw new AppError(
        409,
        "ERR-TAR-CODE-DUPLICATE",
        `Une fiche tarif avec le code "${normalizedCode}" existe déjà`
      );
    }

    const clonedLines: PriceListLineWriteData[] = source.lignes.map((line) => ({
      article_id: line.article_id,
      qte_min: line.qte_min,
      qte_max: line.qte_max,
      prix_unitaire_ht:
        body.revision_pct === 0
          ? line.prix_unitaire_ht
          : applyRevisionPctHalfUp(line.prix_unitaire_ht, body.revision_pct),
      taux_remise_pct: line.taux_remise_pct
    }));

    const created = await this.repository.create({
      tenant_id: ctx.tenantId,
      code: normalizedCode,
      intitule: body.intitule.trim(),
      portee: source.portee,
      client_id: source.client_id,
      categorie_client_id: source.categorie_client_id,
      devise: source.devise,
      date_debut: parseIsoDateUtc(body.date_debut),
      date_fin: parseIsoDateUtc(body.date_fin),
      statut: "BROUILLON",
      created_by: ctx.userId,
      updated_by: ctx.userId,
      lignes: clonedLines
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
        entity_type: "PRICE_LIST",
        entity_id: created.id,
        code: created.code,
        summary: {
          duplicated_from: source.id,
          revision_pct: body.revision_pct,
          lines_count: created.lignes.length
        }
      }
    });

    return toDto(created);
  }

  async resolve(ctx: TenantContext, body: ResolvePriceBody): Promise<ResolvePriceDto> {
    const customer = await this.repository.findCustomer(ctx.tenantId, body.client_id);
    if (!customer) {
      throw new AppError(404, "NOT_FOUND", "Client introuvable");
    }

    const articleSet = await this.repository.findExistingArticleIds(ctx.tenantId, [
      body.article_id
    ]);
    if (!articleSet.has(body.article_id)) {
      throw new AppError(404, "NOT_FOUND", "Article introuvable");
    }

    const targetDate = parseIsoDateUtc(body.date);
    const qtyScaled = decimalStringToScaledBigInt(body.quantity, 3);
    if (qtyScaled <= 0n) {
      throw new AppError(400, "VALIDATION_ERROR", "La quantité doit être strictement positive");
    }

    const candidates = await this.repository.findActivePriceListsForResolution(
      ctx.tenantId,
      body.article_id,
      customer.id,
      customer.categorie_client_id,
      targetDate
    );

    const scopePriority: Record<PriceListScope, number> = {
      CLIENT: 1,
      CONTRAT: 2,
      CATEGORIE_CLIENT: 3,
      GLOBAL: 4
    };

    candidates.sort((a, b) => scopePriority[a.portee] - scopePriority[b.portee]);

    for (const pl of candidates) {
      const matchingLine = pl.lignes.find((line) => {
        if (line.article_id !== body.article_id) return false;
        const minScaled = decimalStringToScaledBigInt(line.qte_min, 3);
        const maxScaled = decimalStringToScaledBigInt(line.qte_max, 3);
        return qtyScaled >= minScaled && qtyScaled <= maxScaled;
      });
      if (matchingLine) {
        return {
          source: pl.portee,
          price_list_id: pl.id,
          prix_unitaire_ht: matchingLine.prix_unitaire_ht,
          taux_remise_pct: matchingLine.taux_remise_pct
        };
      }
    }

    const standard = await this.repository.findStandardPricingForResolution(
      ctx.tenantId,
      body.article_id,
      customer.secteur_zone_id,
      customer.categorie_client_id,
      targetDate
    );
    if (standard) {
      return {
        source: "ARTICLE_STANDARD",
        price_list_id: null,
        prix_unitaire_ht: standard.prix_unitaire_ht,
        taux_remise_pct: "0.00"
      };
    }

    throw new AppError(404, "ERR-TAR-NOT-FOUND", "Aucun tarif actif trouvé pour cette demande");
  }
}
