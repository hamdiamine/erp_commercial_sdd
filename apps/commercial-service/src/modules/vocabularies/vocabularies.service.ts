import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  VocabulariesRepository,
  VocabularyChildRecord,
  VocabularyHierarchyEdge,
  VocabularyRecord,
  VocabularyTypeRecord,
  VocabularyTypeSummaryRecord
} from "./vocabularies.repository.js";
import type {
  AssociateVocabularyChildrenBody,
  CreateVocabularyBody,
  ListVocabulariesQuery,
  ListVocabularyChildrenQuery,
  UpdateVocabularyBody,
  UpdateVocabularyStatusBody
} from "./vocabularies.schema.js";

export interface VocabularyActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export type VocabularyTypeDto = VocabularyTypeRecord;

export interface VocabularyDto {
  id: string;
  tenant_id: string;
  type_vocabulaire_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  ordre_affichage: number;
  statut: VocabularyRecord["statut"];
  children_count: number;
  version_lock: number;
}

export interface VocabularyChildItemDto extends VocabularyDto {
  type_vocabulaire: VocabularyTypeSummaryRecord;
  linked_at: string;
}

function toDto(record: VocabularyRecord): VocabularyDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    type_vocabulaire_id: record.type_vocabulaire_id,
    code: record.code,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    ordre_affichage: record.ordre_affichage,
    statut: record.statut,
    children_count: record.children_count,
    version_lock: record.version_lock
  };
}

function toChildDto(record: VocabularyChildRecord): VocabularyChildItemDto {
  return {
    ...toDto(record),
    type_vocabulaire: record.type_vocabulaire,
    linked_at: record.linked_at.toISOString()
  };
}

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

/**
 * Checks whether `targetNodeId` is reachable from `startNodeId` in the directed graph
 * defined by `adjacency` (BFS without fixed depth limit).
 */
function isReachable(
  adjacency: Map<string, string[]>,
  startNodeId: string,
  targetNodeId: string
): boolean {
  const visited = new Set<string>([startNodeId]);
  const queue: string[] = [startNodeId];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    const neighbors = adjacency.get(current);
    if (!neighbors) continue;

    for (const next of neighbors) {
      if (next === targetNodeId) {
        return true;
      }
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return false;
}

function buildAdjacencyMap(edges: VocabularyHierarchyEdge[]): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const list = adjacency.get(edge.parent_vocabulaire_id);
    if (list) {
      list.push(edge.child_vocabulaire_id);
    } else {
      adjacency.set(edge.parent_vocabulaire_id, [edge.child_vocabulaire_id]);
    }
  }
  return adjacency;
}

export class VocabulariesService {
  constructor(
    private readonly repository: VocabulariesRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async listTypes(ctx: VocabularyActorContext): Promise<VocabularyTypeDto[]> {
    return this.repository.findTypesByTenant(ctx.tenantId);
  }

  async list(
    ctx: VocabularyActorContext,
    query: ListVocabulariesQuery
  ): Promise<VocabularyDto[]> {
    const records = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(query.type_vocabulaire_id !== undefined
        ? { type_vocabulaire_id: query.type_vocabulaire_id }
        : {}),
      ...(query.statut !== undefined ? { statut: query.statut } : {}),
      ...(query.search !== undefined ? { search: query.search } : {})
    });
    return records.map(toDto);
  }

  async getById(ctx: VocabularyActorContext, id: string): Promise<VocabularyDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Vocabulary not found");
    }
    return toDto(record);
  }

  async listChildren(
    ctx: VocabularyActorContext,
    parentId: string,
    query?: ListVocabularyChildrenQuery
  ): Promise<VocabularyChildItemDto[]> {
    const parent = await this.repository.findByIdAndTenant(ctx.tenantId, parentId);
    if (!parent) {
      throw new AppError(404, "NOT_FOUND", "Vocabulary not found");
    }

    const children = await this.repository.findChildrenByParent(ctx.tenantId, parentId);
    const normalizedTypeCode = query?.type_code?.trim().toUpperCase();
    return children
      .filter((child) => {
        if (query?.statut && child.statut !== query.statut) {
          return false;
        }
        if (normalizedTypeCode && child.type_vocabulaire.code.toUpperCase() !== normalizedTypeCode) {
          return false;
        }
        return true;
      })
      .map(toChildDto);
  }

  async create(
    ctx: VocabularyActorContext,
    body: CreateVocabularyBody
  ): Promise<VocabularyDto> {
    const vocabType = await this.repository.findTypeByIdAndTenant(
      ctx.tenantId,
      body.type_vocabulaire_id
    );
    if (!vocabType) {
      throw new AppError(404, "NOT_FOUND", "Vocabulary type not found");
    }

    const normalizedCode = normalizeCode(body.code);
    const duplicate = await this.repository.findByCodeInType(
      ctx.tenantId,
      vocabType.id,
      normalizedCode
    );
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-VOC-DUPLICATE",
        `Vocabulary code '${normalizedCode}' already exists for this type`
      );
    }

    const created = await this.repository.create(ctx.tenantId, {
      type_vocabulaire_id: vocabType.id,
      code: normalizedCode,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: body.libelle_ar?.trim() || null,
      ordre_affichage: body.ordre_affichage ?? 0,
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
        entity_type: "VOCABULARY",
        entity_id: created.id,
        code: created.code,
        summary: {
          type_vocabulaire_id: created.type_vocabulaire_id
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: VocabularyActorContext,
    id: string,
    body: UpdateVocabularyBody
  ): Promise<VocabularyDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Vocabulary not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Vocabulary was modified by another request"
      );
    }

    const changedFields: string[] = [];
    let normalizedCode: string | undefined;

    if (body.code !== undefined) {
      normalizedCode = normalizeCode(body.code);
      if (normalizedCode !== existing.code) {
        const duplicate = await this.repository.findByCodeInType(
          ctx.tenantId,
          existing.type_vocabulaire_id,
          normalizedCode,
          existing.id
        );
        if (duplicate) {
          throw new AppError(
            409,
            "ERR-VOC-DUPLICATE",
            `Vocabulary code '${normalizedCode}' already exists for this type`
          );
        }
        changedFields.push("code");
      }
    }

    if (body.libelle_fr !== undefined && body.libelle_fr.trim() !== existing.libelle_fr) {
      changedFields.push("libelle_fr");
    }
    if (body.libelle_ar !== undefined) {
      const nextAr = body.libelle_ar?.trim() || null;
      if (nextAr !== existing.libelle_ar) {
        changedFields.push("libelle_ar");
      }
    }
    if (body.ordre_affichage !== undefined && body.ordre_affichage !== existing.ordre_affichage) {
      changedFields.push("ordre_affichage");
    }

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
      ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
      ...(body.libelle_ar !== undefined ? { libelle_ar: body.libelle_ar?.trim() || null } : {}),
      ...(body.ordre_affichage !== undefined ? { ordre_affichage: body.ordre_affichage } : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Vocabulary was modified by another request"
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
          entity_type: "VOCABULARY",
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
    ctx: VocabularyActorContext,
    id: string,
    body: UpdateVocabularyStatusBody
  ): Promise<VocabularyDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Vocabulary not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Vocabulary was modified by another request"
      );
    }

    if (body.statut === "INACTIF") {
      const activeChildren = await this.repository.countActiveChildren(ctx.tenantId, id);
      if (activeChildren > 0) {
        throw new AppError(
          409,
          "ERR-VOC-HAS-ACTIVE-CHILDREN",
          "Cannot deactivate a vocabulary that has active child vocabularies"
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
        "Vocabulary was modified by another request"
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
          entity_type: "VOCABULARY",
          entity_id: updated.id,
          code: updated.code,
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toDto(updated);
  }

  async associateChildren(
    ctx: VocabularyActorContext,
    parentId: string,
    body: AssociateVocabularyChildrenBody
  ): Promise<VocabularyChildItemDto[]> {
    const parent = await this.repository.findByIdAndTenant(ctx.tenantId, parentId);
    if (!parent) {
      throw new AppError(404, "NOT_FOUND", "Parent vocabulary not found");
    }

    const uniqueChildIds = [...new Set(body.childIds)];

    if (uniqueChildIds.includes(parentId)) {
      throw new AppError(
        400,
        "ERR-VOC-CYCLE",
        "A vocabulary cannot be associated as its own child"
      );
    }

    const foundChildren = await this.repository.findManyByIdsAndTenant(
      ctx.tenantId,
      uniqueChildIds
    );
    if (foundChildren.length !== uniqueChildIds.length) {
      throw new AppError(404, "NOT_FOUND", "One or more child vocabularies were not found");
    }

    const edges = await this.repository.findAllHierarchyEdgesByTenant(ctx.tenantId);

    const existingDirectChildren = new Set<string>(
      edges
        .filter((edge) => edge.parent_vocabulaire_id === parentId)
        .map((edge) => edge.child_vocabulaire_id)
    );

    for (const childId of uniqueChildIds) {
      if (existingDirectChildren.has(childId)) {
        throw new AppError(
          409,
          "ERR-VOC-LINK-DUPLICATE",
          "One or more vocabularies are already associated as children of this vocabulary"
        );
      }
    }

    const adjacency = buildAdjacencyMap(edges);
    for (const childId of uniqueChildIds) {
      if (isReachable(adjacency, childId, parentId)) {
        throw new AppError(
          400,
          "ERR-VOC-CYCLE",
          "Circular hierarchy reference detected in vocabulary graph"
        );
      }
    }

    await this.repository.createHierarchyLinks(
      ctx.tenantId,
      parentId,
      uniqueChildIds,
      ctx.userId
    );

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.vocabulary_children_linked",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        parent_vocabulary_id: parent.id,
        parent_code: parent.code,
        child_vocabulary_ids: uniqueChildIds
      }
    });

    const children = await this.repository.findChildrenByParent(ctx.tenantId, parentId);
    return children.map(toChildDto);
  }

  async dissociateChild(
    ctx: VocabularyActorContext,
    parentId: string,
    childId: string
  ): Promise<void> {
    const parent = await this.repository.findByIdAndTenant(ctx.tenantId, parentId);
    if (!parent) {
      throw new AppError(404, "NOT_FOUND", "Parent vocabulary not found");
    }

    const child = await this.repository.findByIdAndTenant(ctx.tenantId, childId);
    if (!child) {
      throw new AppError(404, "NOT_FOUND", "Child vocabulary not found");
    }

    const deleted = await this.repository.deleteHierarchyLink(ctx.tenantId, parentId, childId);
    if (!deleted) {
      throw new AppError(404, "NOT_FOUND", "Vocabulary hierarchy link not found");
    }

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.referential.vocabulary_child_unlinked",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        parent_vocabulary_id: parent.id,
        parent_code: parent.code,
        child_vocabulary_id: child.id,
        child_code: child.code
      }
    });
  }
}
