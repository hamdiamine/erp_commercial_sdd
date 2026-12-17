import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  SectorEntityTypeSummary,
  SectorZoneRecord,
  SectorsRepository
} from "./sectors.repository.js";
import type {
  CreateSectorBody,
  ListSectorsQuery,
  UpdateSectorBody,
  UpdateSectorStatusBody
} from "./sectors.schema.js";

export interface SectorActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface SectorZoneDto {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_entite_id: string;
  type_entite: SectorEntityTypeSummary;
  parent_id: string | null;
  path: string;
  responsable_user_id: string | null;
  statut: SectorZoneRecord["statut"];
  description: string | null;
  children_count: number;
  is_code_immutable: boolean;
  version_lock: number;
}

export interface SectorZoneTreeNodeDto extends SectorZoneDto {
  children: SectorZoneTreeNodeDto[];
}

const MAX_TREE_DEPTH = 10;
const ENTITY_TYPE_VOCABULARY_CODE = "TYPE_ENTITE";

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function getPathDepth(materializedPath: string): number {
  return materializedPath.split("/").filter(Boolean).length;
}

function toDto(record: SectorZoneRecord): SectorZoneDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    libelle_fr: record.libelle_fr,
    libelle_ar: record.libelle_ar,
    type_entite_id: record.type_entite_id,
    type_entite: record.type_entite,
    parent_id: record.parent_id,
    path: record.path,
    responsable_user_id: record.responsable_user_id,
    statut: record.statut,
    description: record.description,
    children_count: record.children_count,
    is_code_immutable: record.is_referenced,
    version_lock: record.version_lock
  };
}

interface NormalizedListQuery {
  type_entite_id?: string;
  statut?: ListSectorsQuery["statut"];
  search?: string;
  ancestor_id?: string;
}

function normalizeQuery(query: ListSectorsQuery): NormalizedListQuery {
  const typeEntiteId = query.type_entite_id ?? query.typeEntiteId;
  const search = query.search ?? query.q;
  const ancestorId = query.ancestor_id ?? query.ancestorId;
  return {
    ...(typeEntiteId !== undefined ? { type_entite_id: typeEntiteId } : {}),
    ...(query.statut !== undefined ? { statut: query.statut } : {}),
    ...(search !== undefined ? { search } : {}),
    ...(ancestorId !== undefined ? { ancestor_id: ancestorId } : {})
  };
}

function matchesFilter(record: SectorZoneRecord, query: NormalizedListQuery): boolean {
  if (query.type_entite_id && record.type_entite_id !== query.type_entite_id) {
    return false;
  }
  if (query.statut && record.statut !== query.statut) {
    return false;
  }
  if (query.search) {
    const q = query.search.trim().toLowerCase();
    const inCode = record.code.toLowerCase().includes(q);
    const inFr = record.libelle_fr.toLowerCase().includes(q);
    const inAr = (record.libelle_ar ?? "").toLowerCase().includes(q);
    if (!inCode && !inFr && !inAr) {
      return false;
    }
  }
  return true;
}

function buildSectorTree(
  allRecords: SectorZoneRecord[],
  query: NormalizedListQuery
): SectorZoneTreeNodeDto[] {
  const hasFilter = Boolean(query.type_entite_id || query.statut || query.search);

  const byId = new Map<string, SectorZoneRecord>();
  for (const record of allRecords) {
    byId.set(record.id, record);
  }

  let includedIds: Set<string>;
  if (!hasFilter) {
    includedIds = new Set(allRecords.map((r) => r.id));
  } else {
    includedIds = new Set<string>();
    for (const record of allRecords) {
      if (matchesFilter(record, query)) {
        includedIds.add(record.id);
        let ancestorId = record.parent_id;
        const guard = new Set<string>([record.id]);
        while (ancestorId && !guard.has(ancestorId)) {
          guard.add(ancestorId);
          const ancestor = byId.get(ancestorId);
          if (!ancestor) break;
          includedIds.add(ancestor.id);
          ancestorId = ancestor.parent_id;
        }
      }
    }
  }

  const nodeMap = new Map<string, SectorZoneTreeNodeDto>();
  for (const record of allRecords) {
    if (!includedIds.has(record.id)) continue;
    nodeMap.set(record.id, {
      ...toDto(record),
      children: []
    });
  }

  const roots: SectorZoneTreeNodeDto[] = [];
  for (const node of nodeMap.values()) {
    if (node.parent_id && nodeMap.has(node.parent_id)) {
      nodeMap.get(node.parent_id)?.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (nodes: SectorZoneTreeNodeDto[]): void => {
    nodes.sort((a, b) => a.code.localeCompare(b.code));
    for (const node of nodes) {
      sortNodes(node.children);
    }
  };
  sortNodes(roots);

  return roots;
}

export class SectorsService {
  constructor(
    private readonly repository: SectorsRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(ctx: SectorActorContext, rawQuery: ListSectorsQuery): Promise<SectorZoneDto[]> {
    const query = normalizeQuery(rawQuery);
    let ancestorPath: string | undefined;

    if (query.ancestor_id) {
      const ancestor = await this.repository.findByIdAndTenant(ctx.tenantId, query.ancestor_id);
      if (!ancestor) {
        throw new AppError(404, "NOT_FOUND", "Ancestor sector not found");
      }
      ancestorPath = ancestor.path;
    }

    const records = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(query.type_entite_id !== undefined ? { type_entite_id: query.type_entite_id } : {}),
      ...(query.statut !== undefined ? { statut: query.statut } : {}),
      ...(query.search !== undefined ? { search: query.search } : {}),
      ...(ancestorPath !== undefined ? { ancestor_path: ancestorPath } : {})
    });
    return records.map(toDto);
  }

  async getTree(
    ctx: SectorActorContext,
    rawQuery: ListSectorsQuery = {}
  ): Promise<SectorZoneTreeNodeDto[]> {
    const query = normalizeQuery(rawQuery);
    let ancestorPath: string | undefined;

    if (query.ancestor_id) {
      const ancestor = await this.repository.findByIdAndTenant(ctx.tenantId, query.ancestor_id);
      if (!ancestor) {
        throw new AppError(404, "NOT_FOUND", "Ancestor sector not found");
      }
      ancestorPath = ancestor.path;
    }

    const allRecords = await this.repository.findManyByTenant(
      ctx.tenantId,
      ancestorPath ? { ancestor_path: ancestorPath } : {}
    );
    return buildSectorTree(allRecords, query);
  }

  async getById(ctx: SectorActorContext, id: string): Promise<SectorZoneDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Sector not found");
    }
    return toDto(record);
  }

  /**
   * Validates that `type_entite_id` exists in the same tenant, is active,
   * and belongs to the `TYPE_ENTITE` vocabulary type.
   */
  private async validateEntityType(tenantId: string, typeEntiteId: string): Promise<void> {
    const vocab = await this.repository.findEntityTypeVocabulary(tenantId, typeEntiteId);
    if (!vocab) {
      throw new AppError(404, "NOT_FOUND", "Entity type vocabulary not found");
    }
    if (vocab.vocabulary_type_code !== ENTITY_TYPE_VOCABULARY_CODE || vocab.statut !== "ACTIF") {
      throw new AppError(
        400,
        "ERR-SEC-INVALID-TYPE",
        `type_entite_id must reference an active vocabulary of type '${ENTITY_TYPE_VOCABULARY_CODE}'`
      );
    }
  }

  /**
   * Validates `parent_id` belongs to the same tenant, enforces O(1) anti-cycle
   * via materialized `path`, checks maximum tree depth, and returns the computed `path`.
   */
  private async validateParentAndComputePath(
    tenantId: string,
    nodeId: string,
    parentId: string | null,
    existingNode?: SectorZoneRecord
  ): Promise<string> {
    if (parentId === null) {
      return `/${nodeId}/`;
    }

    if (existingNode && parentId === existingNode.id) {
      throw new AppError(
        400,
        "ERR-SEC-002",
        "A sector cannot be attached as its own parent"
      );
    }

    const targetParent = await this.repository.findByIdAndTenant(tenantId, parentId);
    if (!targetParent) {
      throw new AppError(404, "NOT_FOUND", "Parent sector not found");
    }

    // O(1) multi-level cycle detection using materialized UUID path
    if (existingNode && targetParent.path.includes(`/${existingNode.id}/`)) {
      throw new AppError(
        400,
        "ERR-SEC-002",
        "Circular hierarchy reference detected on sector parent_id"
      );
    }

    const nextDepth = getPathDepth(targetParent.path) + 1;
    if (nextDepth > MAX_TREE_DEPTH) {
      throw new AppError(
        400,
        "ERR-TREE-MAX-DEPTH",
        `Maximum sector hierarchy depth (${String(MAX_TREE_DEPTH)}) exceeded`
      );
    }

    return `${targetParent.path}${nodeId}/`;
  }

  async create(ctx: SectorActorContext, body: CreateSectorBody): Promise<SectorZoneDto> {
    const normalizedCode = normalizeCode(body.code);

    const duplicate = await this.repository.findByCodeInTenant(ctx.tenantId, normalizedCode);
    if (duplicate) {
      throw new AppError(
        409,
        "ERR-SEC-001",
        `Sector code '${normalizedCode}' already exists for this tenant`
      );
    }

    await this.validateEntityType(ctx.tenantId, body.type_entite_id);

    const newId = crypto.randomUUID();
    const parentId = body.parent_id ?? null;
    const computedPath = await this.validateParentAndComputePath(ctx.tenantId, newId, parentId);

    const created = await this.repository.create(ctx.tenantId, {
      id: newId,
      code: normalizedCode,
      libelle_fr: body.libelle_fr.trim(),
      libelle_ar: body.libelle_ar?.trim() || null,
      type_entite_id: body.type_entite_id,
      parent_id: parentId,
      path: computedPath,
      responsable_user_id: body.responsable_user_id ?? null,
      description: body.description?.trim() || null,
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
        entity_type: "SECTOR_ZONE",
        entity_id: created.id,
        code: created.code,
        summary: {
          type_entite_id: created.type_entite_id,
          type_entite_code: created.type_entite.code,
          parent_id: created.parent_id,
          path: created.path
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: SectorActorContext,
    id: string,
    body: UpdateSectorBody
  ): Promise<SectorZoneDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Sector not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Sector was modified by another request"
      );
    }

    const changedFields: string[] = [];
    let normalizedCode: string | undefined;

    if (body.code !== undefined) {
      normalizedCode = normalizeCode(body.code);
      if (normalizedCode !== existing.code) {
        const referenced =
          existing.is_referenced || (await this.repository.isReferenced(ctx.tenantId, id));
        if (referenced) {
          throw new AppError(
            409,
            "ERR-SEC-CODE-IMMUTABLE",
            "Sector code cannot be modified because it is already referenced"
          );
        }

        const duplicate = await this.repository.findByCodeInTenant(
          ctx.tenantId,
          normalizedCode,
          existing.id
        );
        if (duplicate) {
          throw new AppError(
            409,
            "ERR-SEC-001",
            `Sector code '${normalizedCode}' already exists for this tenant`
          );
        }
        changedFields.push("code");
      }
    }

    if (body.type_entite_id !== undefined && body.type_entite_id !== existing.type_entite_id) {
      await this.validateEntityType(ctx.tenantId, body.type_entite_id);
      changedFields.push("type_entite_id");
    }

    let pathUpdate: { old_path: string; new_path: string } | undefined;
    if (body.parent_id !== undefined && body.parent_id !== existing.parent_id) {
      const nextPath = await this.validateParentAndComputePath(
        ctx.tenantId,
        existing.id,
        body.parent_id,
        existing
      );
      pathUpdate = {
        old_path: existing.path,
        new_path: nextPath
      };
      changedFields.push("parent_id", "path");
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
    if (
      body.responsable_user_id !== undefined &&
      body.responsable_user_id !== existing.responsable_user_id
    ) {
      changedFields.push("responsable_user_id");
    }
    if (body.description !== undefined) {
      const nextDesc = body.description?.trim() || null;
      if (nextDesc !== existing.description) {
        changedFields.push("description");
      }
    }

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
      ...(body.libelle_fr !== undefined ? { libelle_fr: body.libelle_fr.trim() } : {}),
      ...(body.libelle_ar !== undefined ? { libelle_ar: body.libelle_ar?.trim() || null } : {}),
      ...(body.type_entite_id !== undefined ? { type_entite_id: body.type_entite_id } : {}),
      ...(body.parent_id !== undefined ? { parent_id: body.parent_id } : {}),
      ...(pathUpdate !== undefined ? { path_update: pathUpdate } : {}),
      ...(body.responsable_user_id !== undefined
        ? { responsable_user_id: body.responsable_user_id }
        : {}),
      ...(body.description !== undefined ? { description: body.description?.trim() || null } : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Sector was modified by another request"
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
          entity_type: "SECTOR_ZONE",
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
    ctx: SectorActorContext,
    id: string,
    body: UpdateSectorStatusBody
  ): Promise<SectorZoneDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Sector not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Sector was modified by another request"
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
        "Sector was modified by another request"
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
          entity_type: "SECTOR_ZONE",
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
