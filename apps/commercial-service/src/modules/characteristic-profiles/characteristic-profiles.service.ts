import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  CharacteristicProfileLineRecord,
  CharacteristicProfileRecord,
  CharacteristicProfilesRepository,
  CreateCharacteristicProfileLineData,
  ProfileVocabularySummary,
  ProfileVocabularyTypeSummary
} from "./characteristic-profiles.repository.js";
import type {
  ActiveStatus,
  CharacteristicProfileLineInput,
  CreateCharacteristicProfileBody,
  ListCharacteristicProfilesQuery,
  ResolveCharacteristicProfileQuery,
  UpdateCharacteristicProfileBody,
  UpdateCharacteristicProfileStatusBody
} from "./characteristic-profiles.schema.js";

export interface CharacteristicProfileActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export type CharacteristicSourceLevel = "TYPE_ARTICLE" | "MARQUE" | "MODELE";

export interface CharacteristicProfileLineDto {
  id: string;
  tenant_id: string;
  profil_id: string;
  type_caracteristique_id: string;
  type_caracteristique: ProfileVocabularySummary;
  saisie_libre: boolean;
  type_vocabulaire_id: string | null;
  type_vocabulaire: ProfileVocabularyTypeSummary | null;
  obligatoire: boolean;
  ordre_affichage: number;
  unite_affichage: string | null;
  inclure_designation_pdf: boolean;
}

export interface CharacteristicProfileDto {
  id: string;
  tenant_id: string;
  type_article_id: string;
  type_article: ProfileVocabularySummary;
  marque_id: string | null;
  marque: ProfileVocabularySummary | null;
  modele_id: string | null;
  modele: ProfileVocabularySummary | null;
  heriter_parent: boolean;
  statut: ActiveStatus;
  lignes: CharacteristicProfileLineDto[];
  lignes_count: number;
  version_lock: number;
  created_at: string;
  updated_at: string;
}

export interface ResolvedCharacteristicLineDto {
  type_caracteristique_id: string;
  type_caracteristique: ProfileVocabularySummary;
  saisie_libre: boolean;
  type_vocabulaire_id: string | null;
  type_vocabulaire: ProfileVocabularyTypeSummary | null;
  obligatoire: boolean;
  ordre_affichage: number;
  unite_affichage: string | null;
  inclure_designation_pdf: boolean;
  source_level: CharacteristicSourceLevel;
  vocabulary_options: ProfileVocabularySummary[];
}

export interface ResolvedCharacteristicProfileDto {
  type_article_id: string;
  marque_id: string | null;
  modele_id: string | null;
  lignes: ResolvedCharacteristicLineDto[];
}

export interface PaginatedCharacteristicProfilesDto {
  data: CharacteristicProfileDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

const VOCAB_TYPE_ARTICLE = "TYPE_ARTICLE";
const VOCAB_MARQUE = "MARQUE";
const VOCAB_MODELE = "MODELE";
const VOCAB_TYPE_CARACTERISTIQUE = "TYPE_CARACTERISTIQUE";

function toLineDto(line: CharacteristicProfileLineRecord): CharacteristicProfileLineDto {
  return {
    id: line.id,
    tenant_id: line.tenant_id,
    profil_id: line.profil_id,
    type_caracteristique_id: line.type_caracteristique_id,
    type_caracteristique: line.type_caracteristique,
    saisie_libre: line.saisie_libre,
    type_vocabulaire_id: line.type_vocabulaire_id,
    type_vocabulaire: line.type_vocabulaire,
    obligatoire: line.obligatoire,
    ordre_affichage: line.ordre_affichage,
    unite_affichage: line.unite_affichage,
    inclure_designation_pdf: line.inclure_designation_pdf
  };
}

function toDto(record: CharacteristicProfileRecord): CharacteristicProfileDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    type_article_id: record.type_article_id,
    type_article: record.type_article,
    marque_id: record.marque_id,
    marque: record.marque,
    modele_id: record.modele_id,
    modele: record.modele,
    heriter_parent: record.heriter_parent,
    statut: record.statut,
    lignes: record.lignes.map(toLineDto),
    lignes_count: record.lignes.length,
    version_lock: record.version_lock,
    created_at: record.created_at.toISOString(),
    updated_at: record.updated_at.toISOString()
  };
}

function buildProfileAuditCode(record: CharacteristicProfileRecord): string {
  const parts = [record.type_article.code];
  if (record.marque) parts.push(record.marque.code);
  if (record.modele) parts.push(record.modele.code);
  return parts.join("/");
}

export class CharacteristicProfilesService {
  constructor(
    private readonly repository: CharacteristicProfilesRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: CharacteristicProfileActorContext,
    query: ListCharacteristicProfilesQuery
  ): Promise<PaginatedCharacteristicProfilesDto> {
    const typeArticleId = query.type_article_id ?? query.typeArticleId;
    const marqueId = query.marque_id ?? query.marqueId;
    const modeleId = query.modele_id ?? query.modeleId;

    const { items, total } = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(typeArticleId ? { type_article_id: typeArticleId } : {}),
      ...(marqueId ? { marque_id: marqueId } : {}),
      ...(modeleId ? { modele_id: modeleId } : {}),
      ...(query.statut ? { statut: query.statut } : {}),
      ...(query.q ? { q: query.q } : {}),
      page: query.page,
      limit: query.limit
    });

    return {
      data: items.map(toDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  async getById(
    ctx: CharacteristicProfileActorContext,
    id: string
  ): Promise<CharacteristicProfileDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Characteristic profile not found");
    }
    return toDto(record);
  }

  async resolve(
    ctx: CharacteristicProfileActorContext,
    query: ResolveCharacteristicProfileQuery
  ): Promise<ResolvedCharacteristicProfileDto> {
    const typeArticleId = query.typeArticleId ?? query.type_article_id;
    if (!typeArticleId) {
      throw new AppError(400, "VALIDATION_ERROR", "typeArticleId is required");
    }
    const marqueId = query.marqueId ?? query.marque_id ?? null;
    const modeleId = query.modeleId ?? query.modele_id ?? null;

    if (modeleId && !marqueId) {
      throw new AppError(
        400,
        "ERR-CHAR-PROF-MODEL-REQUIRES-BRAND",
        "modeleId cannot be provided without marqueId"
      );
    }

    // Tenant isolation checks on referenced vocabularies
    const typeVocab = await this.repository.findVocabularyByIdAndTenant(
      ctx.tenantId,
      typeArticleId
    );
    if (!typeVocab) {
      throw new AppError(404, "NOT_FOUND", "Article type vocabulary not found");
    }

    if (marqueId) {
      const brandVocab = await this.repository.findVocabularyByIdAndTenant(ctx.tenantId, marqueId);
      if (!brandVocab) {
        throw new AppError(404, "NOT_FOUND", "Brand vocabulary not found");
      }
    }

    if (modeleId) {
      const modelVocab = await this.repository.findVocabularyByIdAndTenant(ctx.tenantId, modeleId);
      if (!modelVocab) {
        throw new AppError(404, "NOT_FOUND", "Model vocabulary not found");
      }
    }

    return this.resolveByAxes(ctx.tenantId, typeArticleId, marqueId, modeleId);
  }

  /**
   * Deterministic resolution algorithm (reusable by CatalogService):
   * Level 1 (TYPE_ARTICLE) -> Level 2 (MARQUE) -> Level 3 (MODELE).
   */
  async resolveByAxes(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ): Promise<ResolvedCharacteristicProfileDto> {
    const { level1, level2, level3 } = await this.repository.findActiveChainForResolve(
      tenantId,
      typeArticleId,
      marqueId,
      modeleId
    );

    interface AccumulatedLine {
      line: CharacteristicProfileLineRecord;
      source_level: CharacteristicSourceLevel;
    }

    let accumulated = new Map<string, AccumulatedLine>();

    const applyLevel = (
      profile: CharacteristicProfileRecord | null,
      level: CharacteristicSourceLevel
    ): void => {
      if (!profile) return;
      if (!profile.heriter_parent) {
        accumulated = new Map<string, AccumulatedLine>();
      }
      for (const line of profile.lignes) {
        accumulated.set(line.type_caracteristique_id, {
          line,
          source_level: level
        });
      }
    };

    applyLevel(level1, "TYPE_ARTICLE");
    applyLevel(level2, "MARQUE");
    applyLevel(level3, "MODELE");

    const ordered = Array.from(accumulated.values()).sort((a, b) => {
      if (a.line.ordre_affichage !== b.line.ordre_affichage) {
        return a.line.ordre_affichage - b.line.ordre_affichage;
      }
      return a.line.type_caracteristique.libelle_fr.localeCompare(
        b.line.type_caracteristique.libelle_fr,
        "fr"
      );
    });

    const closedVocabTypeIds = Array.from(
      new Set(
        ordered
          .filter((entry) => !entry.line.saisie_libre && entry.line.type_vocabulaire_id)
          .map((entry) => entry.line.type_vocabulaire_id as string)
      )
    );

    const optionsByTypeId = await this.repository.findActiveVocabulariesByTypeIds(
      tenantId,
      closedVocabTypeIds
    );

    const lignes: ResolvedCharacteristicLineDto[] = ordered.map(({ line, source_level }) => ({
      type_caracteristique_id: line.type_caracteristique_id,
      type_caracteristique: line.type_caracteristique,
      saisie_libre: line.saisie_libre,
      type_vocabulaire_id: line.type_vocabulaire_id,
      type_vocabulaire: line.type_vocabulaire,
      obligatoire: line.obligatoire,
      ordre_affichage: line.ordre_affichage,
      unite_affichage: line.unite_affichage,
      inclure_designation_pdf: line.inclure_designation_pdf,
      source_level,
      vocabulary_options:
        !line.saisie_libre && line.type_vocabulaire_id
          ? (optionsByTypeId.get(line.type_vocabulaire_id) ?? [])
          : []
    }));

    return {
      type_article_id: typeArticleId,
      marque_id: marqueId,
      modele_id: modeleId,
      lignes
    };
  }

  async create(
    ctx: CharacteristicProfileActorContext,
    body: CreateCharacteristicProfileBody
  ): Promise<CharacteristicProfileDto> {
    const marqueId = body.marque_id ?? null;
    const modeleId = body.modele_id ?? null;

    await this.validateAxes(ctx.tenantId, body.type_article_id, marqueId, modeleId);

    const existing = await this.repository.findByAxesAndTenant(
      ctx.tenantId,
      body.type_article_id,
      marqueId,
      modeleId
    );
    if (existing) {
      throw new AppError(
        409,
        "ERR-CHAR-PROF-DUPLICATE",
        "A characteristic profile already exists for this combination of axes"
      );
    }

    const validatedLines = await this.validateLines(ctx.tenantId, body.lignes);

    const created = await this.repository.create(ctx.tenantId, {
      type_article_id: body.type_article_id,
      marque_id: marqueId,
      modele_id: modeleId,
      heriter_parent: body.heriter_parent,
      lignes: validatedLines,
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
        entity_type: "CHARACTERISTIC_PROFILE",
        entity_id: created.id,
        code: buildProfileAuditCode(created),
        summary: {
          type_article_id: created.type_article_id,
          marque_id: created.marque_id,
          modele_id: created.modele_id,
          heriter_parent: created.heriter_parent,
          lignes_count: created.lignes.length
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: CharacteristicProfileActorContext,
    id: string,
    body: UpdateCharacteristicProfileBody
  ): Promise<CharacteristicProfileDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Characteristic profile not found");
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Characteristic profile was modified by another user"
      );
    }

    const nextTypeArticleId = body.type_article_id ?? existing.type_article_id;
    const nextMarqueId = body.marque_id !== undefined ? body.marque_id : existing.marque_id;
    const nextModeleId = body.modele_id !== undefined ? body.modele_id : existing.modele_id;

    const axesChanged =
      nextTypeArticleId !== existing.type_article_id ||
      nextMarqueId !== existing.marque_id ||
      nextModeleId !== existing.modele_id;

    if (axesChanged) {
      await this.validateAxes(ctx.tenantId, nextTypeArticleId, nextMarqueId, nextModeleId);
      const duplicate = await this.repository.findByAxesAndTenant(
        ctx.tenantId,
        nextTypeArticleId,
        nextMarqueId,
        nextModeleId
      );
      if (duplicate && duplicate.id !== existing.id) {
        throw new AppError(
          409,
          "ERR-CHAR-PROF-DUPLICATE",
          "A characteristic profile already exists for this combination of axes"
        );
      }
    }

    const validatedLines =
      body.lignes !== undefined ? await this.validateLines(ctx.tenantId, body.lignes) : undefined;

    const changedFields: string[] = [];
    if (body.type_article_id !== undefined && body.type_article_id !== existing.type_article_id) {
      changedFields.push("type_article_id");
    }
    if (body.marque_id !== undefined && body.marque_id !== existing.marque_id) {
      changedFields.push("marque_id");
    }
    if (body.modele_id !== undefined && body.modele_id !== existing.modele_id) {
      changedFields.push("modele_id");
    }
    if (body.heriter_parent !== undefined && body.heriter_parent !== existing.heriter_parent) {
      changedFields.push("heriter_parent");
    }
    if (body.lignes !== undefined) {
      changedFields.push("lignes");
    }

    const updated = await this.repository.update(ctx.tenantId, existing.id, {
      ...(body.type_article_id !== undefined ? { type_article_id: body.type_article_id } : {}),
      ...(body.marque_id !== undefined ? { marque_id: body.marque_id } : {}),
      ...(body.modele_id !== undefined ? { modele_id: body.modele_id } : {}),
      ...(body.heriter_parent !== undefined ? { heriter_parent: body.heriter_parent } : {}),
      ...(validatedLines !== undefined ? { lignes: validatedLines } : {}),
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
          entity_type: "CHARACTERISTIC_PROFILE",
          entity_id: updated.id,
          code: buildProfileAuditCode(updated),
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toDto(updated);
  }

  async updateStatus(
    ctx: CharacteristicProfileActorContext,
    id: string,
    body: UpdateCharacteristicProfileStatusBody
  ): Promise<CharacteristicProfileDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Characteristic profile not found");
    }

    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Characteristic profile was modified by another user"
      );
    }

    if (existing.statut === body.statut) {
      return toDto(existing);
    }

    const updated = await this.repository.updateStatus(
      ctx.tenantId,
      existing.id,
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
        entity_type: "CHARACTERISTIC_PROFILE",
        entity_id: updated.id,
        code: buildProfileAuditCode(updated),
        previous_status: existing.statut,
        new_status: updated.statut
      }
    });

    return toDto(updated);
  }

  private async validateAxes(
    tenantId: string,
    typeArticleId: string,
    marqueId: string | null,
    modeleId: string | null
  ): Promise<void> {
    if (modeleId && !marqueId) {
      throw new AppError(
        400,
        "ERR-CHAR-PROF-MODEL-REQUIRES-BRAND",
        "modele_id cannot be set without marque_id"
      );
    }

    const typeArticle = await this.repository.findVocabularyByIdAndTenant(tenantId, typeArticleId);
    if (!typeArticle) {
      throw new AppError(404, "NOT_FOUND", "Article type vocabulary not found");
    }
    if (
      typeArticle.statut !== "ACTIF" ||
      typeArticle.vocabulary_type_code.toUpperCase() !== VOCAB_TYPE_ARTICLE
    ) {
      throw new AppError(
        400,
        "ERR-ART-INVALID-TYPE",
        "type_article_id must reference an active TYPE_ARTICLE vocabulary"
      );
    }

    if (marqueId) {
      const marque = await this.repository.findVocabularyByIdAndTenant(tenantId, marqueId);
      if (!marque) {
        throw new AppError(404, "NOT_FOUND", "Brand vocabulary not found");
      }
      if (
        marque.statut !== "ACTIF" ||
        marque.vocabulary_type_code.toUpperCase() !== VOCAB_MARQUE
      ) {
        throw new AppError(
          400,
          "ERR-ART-INVALID-BRAND",
          "marque_id must reference an active MARQUE vocabulary"
        );
      }

      const brandChildrenCount = await this.repository.countHierarchyChildrenByParentAndTypeCode(
        tenantId,
        typeArticleId,
        VOCAB_MARQUE
      );
      if (brandChildrenCount > 0) {
        const linked = await this.repository.hasHierarchyLink(tenantId, typeArticleId, marqueId);
        if (!linked) {
          throw new AppError(
            400,
            "ERR-ART-BRAND-HIERARCHY-MISMATCH",
            "marque_id is not linked as a child of type_article_id in vocabulary hierarchy"
          );
        }
      }
    }

    if (modeleId && marqueId) {
      const modele = await this.repository.findVocabularyByIdAndTenant(tenantId, modeleId);
      if (!modele) {
        throw new AppError(404, "NOT_FOUND", "Model vocabulary not found");
      }
      if (
        modele.statut !== "ACTIF" ||
        modele.vocabulary_type_code.toUpperCase() !== VOCAB_MODELE
      ) {
        throw new AppError(
          400,
          "ERR-ART-INVALID-MODEL",
          "modele_id must reference an active MODELE vocabulary"
        );
      }

      const linked = await this.repository.hasHierarchyLink(tenantId, marqueId, modeleId);
      if (!linked) {
        throw new AppError(
          400,
          "ERR-ART-MODEL-HIERARCHY-MISMATCH",
          "modele_id is not linked as a child of marque_id in vocabulary hierarchy"
        );
      }
    }
  }

  private async validateLines(
    tenantId: string,
    lines: readonly CharacteristicProfileLineInput[]
  ): Promise<CreateCharacteristicProfileLineData[]> {
    const seenCharTypeIds = new Set<string>();
    const result: CreateCharacteristicProfileLineData[] = [];

    for (const line of lines) {
      if (seenCharTypeIds.has(line.type_caracteristique_id)) {
        throw new AppError(
          400,
          "ERR-CHAR-PROF-DUPLICATE-LINE",
          "Duplicate type_caracteristique_id in profile lines"
        );
      }
      seenCharTypeIds.add(line.type_caracteristique_id);

      const charVocab = await this.repository.findVocabularyByIdAndTenant(
        tenantId,
        line.type_caracteristique_id
      );
      if (!charVocab) {
        throw new AppError(404, "NOT_FOUND", "Characteristic type vocabulary not found");
      }
      if (
        charVocab.statut !== "ACTIF" ||
        charVocab.vocabulary_type_code.toUpperCase() !== VOCAB_TYPE_CARACTERISTIQUE
      ) {
        throw new AppError(
          400,
          "ERR-CHAR-PROF-INVALID-CHAR-TYPE",
          "type_caracteristique_id must reference an active TYPE_CARACTERISTIQUE vocabulary"
        );
      }

      const typeVocabId = line.type_vocabulaire_id ?? null;
      if (line.saisie_libre) {
        if (typeVocabId !== null) {
          throw new AppError(
            400,
            "ERR-CHAR-PROF-VOCAB-TYPE-FORBIDDEN",
            "type_vocabulaire_id must be null when saisie_libre is true"
          );
        }
      } else {
        if (typeVocabId === null) {
          throw new AppError(
            400,
            "ERR-CHAR-PROF-VOCAB-TYPE-REQUIRED",
            "type_vocabulaire_id is required when saisie_libre is false"
          );
        }
        const vocabType = await this.repository.findVocabularyTypeByIdAndTenant(
          tenantId,
          typeVocabId
        );
        if (!vocabType) {
          throw new AppError(404, "NOT_FOUND", "Vocabulary type not found");
        }
      }

      result.push({
        type_caracteristique_id: line.type_caracteristique_id,
        saisie_libre: line.saisie_libre,
        type_vocabulaire_id: line.saisie_libre ? null : typeVocabId,
        obligatoire: line.obligatoire ?? false,
        ordre_affichage: line.ordre_affichage ?? 0,
        unite_affichage: line.unite_affichage?.trim() || null,
        inclure_designation_pdf: line.inclure_designation_pdf ?? false
      });
    }

    return result;
  }
}
