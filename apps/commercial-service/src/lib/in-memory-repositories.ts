import crypto from "node:crypto";
import type {
  ListSystemParametersFilter,
  SystemParameterRecord,
  SystemParametersRepository,
  UpdateSystemParameterValuesInput
} from "../modules/system-parameters/system-parameters.repository.js";
import type {
  CreateVocabularyInput,
  ListVocabulariesFilter,
  UpdateVocabularyInput,
  VocabulariesRepository,
  VocabularyChildRecord,
  VocabularyHierarchyEdge,
  VocabularyRecord,
  VocabularyTypeRecord
} from "../modules/vocabularies/vocabularies.repository.js";
import type { ActiveStatus } from "../modules/vocabularies/vocabularies.schema.js";

export class InMemorySystemParametersRepository implements SystemParametersRepository {
  public readonly items: SystemParameterRecord[] = [];

  seed(record: Omit<SystemParameterRecord, "created_at" | "updated_at">): SystemParameterRecord {
    const now = new Date();
    const full: SystemParameterRecord = { ...record, created_at: now, updated_at: now };
    this.items.push(full);
    return full;
  }

  async findManyByTenant(
    tenantId: string,
    filter: ListSystemParametersFilter
  ): Promise<SystemParameterRecord[]> {
    const search = filter.search?.trim().toLowerCase();
    return this.items
      .filter((item) => {
        if (item.tenant_id !== tenantId) return false;
        if (filter.type_valeur && item.type_valeur !== filter.type_valeur) return false;
        if (search && search.length > 0) {
          const hay = `${item.code} ${item.libelle_fr} ${item.libelle_ar ?? ""}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<SystemParameterRecord | null> {
    return this.items.find((item) => item.id === id && item.tenant_id === tenantId) ?? null;
  }

  async updateValue(
    tenantId: string,
    id: string,
    input: UpdateSystemParameterValuesInput
  ): Promise<SystemParameterRecord | null> {
    const item = this.items.find((r) => r.id === id && r.tenant_id === tenantId);
    if (!item) return null;
    if (
      input.expected_version_lock !== undefined &&
      item.version_lock !== input.expected_version_lock
    ) {
      return null;
    }

    item.valeur_numerique = input.valeur_numerique;
    item.valeur_string = input.valeur_string;
    item.updated_by = input.updated_by;
    item.updated_at = new Date();
    item.version_lock += 1;
    return { ...item };
  }
}

interface InMemoryHierarchyLink {
  id: string;
  tenant_id: string;
  parent_vocabulaire_id: string;
  child_vocabulaire_id: string;
  created_at: Date;
  created_by: string;
}

export class InMemoryVocabulariesRepository implements VocabulariesRepository {
  public readonly types: VocabularyTypeRecord[] = [];
  public readonly items: VocabularyRecord[] = [];
  public readonly links: InMemoryHierarchyLink[] = [];

  seedType(type: VocabularyTypeRecord): VocabularyTypeRecord {
    this.types.push(type);
    return type;
  }

  private withChildrenCount(record: VocabularyRecord): VocabularyRecord {
    const childrenCount = this.links.filter(
      (link) => link.tenant_id === record.tenant_id && link.parent_vocabulaire_id === record.id
    ).length;
    return {
      ...record,
      children_count: childrenCount
    };
  }

  async findTypesByTenant(tenantId: string): Promise<VocabularyTypeRecord[]> {
    return this.types
      .filter((t) => t.tenant_id === tenantId)
      .sort((a, b) => a.libelle_fr.localeCompare(b.libelle_fr));
  }

  async findTypeByIdAndTenant(
    tenantId: string,
    id: string
  ): Promise<VocabularyTypeRecord | null> {
    return this.types.find((t) => t.id === id && t.tenant_id === tenantId) ?? null;
  }

  async findManyByTenant(
    tenantId: string,
    filter: ListVocabulariesFilter
  ): Promise<VocabularyRecord[]> {
    const search = filter.search?.trim().toLowerCase();
    return this.items
      .filter((item) => {
        if (item.tenant_id !== tenantId) return false;
        if (
          filter.type_vocabulaire_id &&
          item.type_vocabulaire_id !== filter.type_vocabulaire_id
        ) {
          return false;
        }
        if (filter.statut && item.statut !== filter.statut) return false;
        if (search && search.length > 0) {
          const hay = `${item.code} ${item.libelle_fr} ${item.libelle_ar ?? ""}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => a.ordre_affichage - b.ordre_affichage || a.code.localeCompare(b.code))
      .map((item) => this.withChildrenCount(item));
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<VocabularyRecord | null> {
    const item = this.items.find((r) => r.id === id && r.tenant_id === tenantId);
    return item ? this.withChildrenCount(item) : null;
  }

  async findManyByIdsAndTenant(tenantId: string, ids: string[]): Promise<VocabularyRecord[]> {
    const idSet = new Set(ids);
    return this.items
      .filter((item) => item.tenant_id === tenantId && idSet.has(item.id))
      .map((item) => this.withChildrenCount(item));
  }

  async findByCodeInType(
    tenantId: string,
    typeId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<VocabularyRecord | null> {
    const found = this.items.find(
      (item) =>
        item.tenant_id === tenantId &&
        item.type_vocabulaire_id === typeId &&
        item.code === normalizedCode &&
        item.id !== excludeId
    );
    return found ? this.withChildrenCount(found) : null;
  }

  async countActiveChildren(tenantId: string, parentId: string): Promise<number> {
    const childIds = new Set(
      this.links
        .filter((l) => l.tenant_id === tenantId && l.parent_vocabulaire_id === parentId)
        .map((l) => l.child_vocabulaire_id)
    );
    return this.items.filter(
      (item) => item.tenant_id === tenantId && childIds.has(item.id) && item.statut === "ACTIF"
    ).length;
  }

  async findChildrenByParent(
    tenantId: string,
    parentId: string
  ): Promise<VocabularyChildRecord[]> {
    const directLinks = this.links.filter(
      (l) => l.tenant_id === tenantId && l.parent_vocabulaire_id === parentId
    );

    const results: VocabularyChildRecord[] = [];
    for (const link of directLinks) {
      const child = this.items.find(
        (item) => item.id === link.child_vocabulaire_id && item.tenant_id === tenantId
      );
      if (!child) continue;
      const vt = this.types.find(
        (t) => t.id === child.type_vocabulaire_id && t.tenant_id === tenantId
      );
      if (!vt) continue;

      results.push({
        ...this.withChildrenCount(child),
        type_vocabulaire: {
          id: vt.id,
          code: vt.code,
          libelle_fr: vt.libelle_fr,
          libelle_ar: vt.libelle_ar
        },
        linked_at: link.created_at
      });
    }

    return results.sort(
      (a, b) => a.ordre_affichage - b.ordre_affichage || a.code.localeCompare(b.code)
    );
  }

  async findAllHierarchyEdgesByTenant(tenantId: string): Promise<VocabularyHierarchyEdge[]> {
    return this.links
      .filter((l) => l.tenant_id === tenantId)
      .map((l) => ({
        parent_vocabulaire_id: l.parent_vocabulaire_id,
        child_vocabulaire_id: l.child_vocabulaire_id
      }));
  }

  async createHierarchyLinks(
    tenantId: string,
    parentId: string,
    childIds: string[],
    createdBy: string
  ): Promise<void> {
    const now = new Date();
    for (const childId of childIds) {
      this.links.push({
        id: crypto.randomUUID(),
        tenant_id: tenantId,
        parent_vocabulaire_id: parentId,
        child_vocabulaire_id: childId,
        created_at: now,
        created_by: createdBy
      });
    }
  }

  async deleteHierarchyLink(
    tenantId: string,
    parentId: string,
    childId: string
  ): Promise<boolean> {
    const idx = this.links.findIndex(
      (l) =>
        l.tenant_id === tenantId &&
        l.parent_vocabulaire_id === parentId &&
        l.child_vocabulaire_id === childId
    );
    if (idx === -1) {
      return false;
    }
    this.links.splice(idx, 1);
    return true;
  }

  async create(tenantId: string, input: CreateVocabularyInput): Promise<VocabularyRecord> {
    const now = new Date();
    const record: VocabularyRecord = {
      id: crypto.randomUUID(),
      tenant_id: tenantId,
      type_vocabulaire_id: input.type_vocabulaire_id,
      code: input.code,
      libelle_fr: input.libelle_fr,
      libelle_ar: input.libelle_ar,
      ordre_affichage: input.ordre_affichage,
      statut: "ACTIF",
      children_count: 0,
      version_lock: 1,
      created_at: now,
      created_by: input.created_by,
      updated_at: now,
      updated_by: input.created_by
    };
    this.items.push(record);
    return this.withChildrenCount(record);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateVocabularyInput
  ): Promise<VocabularyRecord | null> {
    const item = this.items.find((r) => r.id === id && r.tenant_id === tenantId);
    if (!item) return null;
    if (
      input.expected_version_lock !== undefined &&
      item.version_lock !== input.expected_version_lock
    ) {
      return null;
    }

    if (input.code !== undefined) item.code = input.code;
    if (input.libelle_fr !== undefined) item.libelle_fr = input.libelle_fr;
    if (input.libelle_ar !== undefined) item.libelle_ar = input.libelle_ar;
    if (input.ordre_affichage !== undefined) item.ordre_affichage = input.ordre_affichage;
    item.updated_by = input.updated_by;
    item.updated_at = new Date();
    item.version_lock += 1;
    return this.withChildrenCount(item);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<VocabularyRecord | null> {
    const item = this.items.find((r) => r.id === id && r.tenant_id === tenantId);
    if (!item) return null;
    if (expectedVersionLock !== undefined && item.version_lock !== expectedVersionLock) {
      return null;
    }

    item.statut = statut;
    item.updated_by = updatedBy;
    item.updated_at = new Date();
    item.version_lock += 1;
    return this.withChildrenCount(item);
  }
}
