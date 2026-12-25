import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  SupplierPaymentTermSummary,
  SupplierRecord,
  SuppliersRepository
} from "./suppliers.repository.js";
import type {
  CreateSupplierBody,
  ListSuppliersQuery,
  UpdateSupplierBody,
  UpdateSupplierStatusBody
} from "./suppliers.schema.js";

export interface SupplierActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface SupplierDto {
  id: string;
  tenant_id: string;
  code: string;
  raison_sociale: string;
  matricule_fiscal: string | null;
  registre_rne: string | null;
  categorie_fournisseur: "LOCAL" | "ETRANGER" | "ETAT" | "AUTRE";
  regime_tva: "ASSUJETTI" | "NON_ASSUJETTI" | "SUSPENSION";
  delai_paiement_jours: number;
  devise_defaut: string;
  modalite_paiement_id: string | null;
  modalite_paiement: SupplierPaymentTermSummary | null;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  ville: string | null;
  code_postal: string | null;
  pays: string | null;
  notes: string | null;
  contacts_json: unknown[];
  statut: "ACTIF" | "INACTIF";
  version_lock: number;
}

export interface SupplierListResponseDto {
  data: SupplierDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

function normalizeNullableString(val: string | null | undefined): string | null {
  if (val === undefined || val === null) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function validateSupplierTaxId(
  category: "LOCAL" | "ETRANGER" | "ETAT" | "AUTRE",
  matriculeFiscal: string | null
): void {
  if ((category === "LOCAL" || category === "ETAT") && !matriculeFiscal) {
    throw new AppError(
      400,
      "ERR-FRN-TAX-ID-REQUIRED",
      "Matricule fiscal is required for LOCAL and ETAT suppliers"
    );
  }
}

function toDto(record: SupplierRecord): SupplierDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code: record.code,
    raison_sociale: record.raison_sociale,
    matricule_fiscal: record.matricule_fiscal,
    registre_rne: record.registre_rne,
    categorie_fournisseur: record.categorie_fournisseur,
    regime_tva: record.regime_tva,
    delai_paiement_jours: record.delai_paiement_jours,
    devise_defaut: record.devise_defaut,
    modalite_paiement_id: record.modalite_paiement_id,
    modalite_paiement: record.modalite_paiement,
    email: record.email,
    telephone: record.telephone,
    adresse: record.adresse,
    ville: record.ville,
    code_postal: record.code_postal,
    pays: record.pays,
    notes: record.notes,
    contacts_json: record.contacts_json,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

export class SuppliersService {
  constructor(
    private readonly repository: SuppliersRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(ctx: SupplierActorContext, query: ListSuppliersQuery): Promise<SupplierListResponseDto> {
    const search = query.search ?? query.q;
    const { items, total } = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(search ? { search } : {}),
      ...(query.categorie_fournisseur
        ? { categorie_fournisseur: query.categorie_fournisseur }
        : {}),
      ...(query.regime_tva ? { regime_tva: query.regime_tva } : {}),
      ...(query.statut ? { statut: query.statut } : {}),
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

  async getById(ctx: SupplierActorContext, id: string): Promise<SupplierDto> {
    const record = await this.repository.findById(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "ERR-FRN-NOT-FOUND", "Supplier not found");
    }
    return toDto(record);
  }

  async create(ctx: SupplierActorContext, body: CreateSupplierBody): Promise<SupplierDto> {
    const normalizedCode = body.code.trim().toUpperCase();
    const existing = await this.repository.findByCode(ctx.tenantId, normalizedCode);
    if (existing) {
      throw new AppError(
        409,
        "ERR-FRN-DUPLICATE-CODE",
        `Supplier code "${normalizedCode}" already exists`
      );
    }

    const matriculeFiscal = normalizeNullableString(body.matricule_fiscal)?.toUpperCase() ?? null;
    validateSupplierTaxId(body.categorie_fournisseur, matriculeFiscal);

    if (body.modalite_paiement_id) {
      const paymentTerm = await this.repository.findPaymentTermById(
        ctx.tenantId,
        body.modalite_paiement_id
      );
      if (!paymentTerm) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "Payment term not found");
      }
    }

    const created = await this.repository.create(ctx.tenantId, {
      code: normalizedCode,
      raison_sociale: body.raison_sociale.trim(),
      matricule_fiscal: matriculeFiscal,
      registre_rne: normalizeNullableString(body.registre_rne),
      categorie_fournisseur: body.categorie_fournisseur,
      regime_tva: body.regime_tva,
      delai_paiement_jours: body.delai_paiement_jours,
      devise_defaut: body.devise_defaut,
      modalite_paiement_id: body.modalite_paiement_id ?? null,
      email: normalizeNullableString(body.email),
      telephone: normalizeNullableString(body.telephone),
      adresse: normalizeNullableString(body.adresse),
      ville: normalizeNullableString(body.ville),
      code_postal: normalizeNullableString(body.code_postal),
      pays: normalizeNullableString(body.pays) ?? "Tunisie",
      notes: normalizeNullableString(body.notes),
      contacts_json: body.contacts_json,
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
        entity_type: "SUPPLIER",
        entity_id: created.id,
        code: created.code,
        summary: {
          raison_sociale: created.raison_sociale,
          categorie_fournisseur: created.categorie_fournisseur,
          regime_tva: created.regime_tva
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: SupplierActorContext,
    id: string,
    body: UpdateSupplierBody
  ): Promise<SupplierDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-FRN-NOT-FOUND", "Supplier not found");
    }

    const nextCode =
      body.code !== undefined ? body.code.trim().toUpperCase() : existing.code;
    if (nextCode !== existing.code) {
      const dup = await this.repository.findByCode(ctx.tenantId, nextCode, id);
      if (dup) {
        throw new AppError(
          409,
          "ERR-FRN-DUPLICATE-CODE",
          `Supplier code "${nextCode}" already exists`
        );
      }
    }

    const nextCategory = body.categorie_fournisseur ?? existing.categorie_fournisseur;
    const nextMf =
      body.matricule_fiscal !== undefined
        ? normalizeNullableString(body.matricule_fiscal)?.toUpperCase() ?? null
        : existing.matricule_fiscal;
    validateSupplierTaxId(nextCategory, nextMf);

    if (body.modalite_paiement_id) {
      const paymentTerm = await this.repository.findPaymentTermById(
        ctx.tenantId,
        body.modalite_paiement_id
      );
      if (!paymentTerm) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "Payment term not found");
      }
    }

    const changedFields: string[] = [];
    if (body.code !== undefined) changedFields.push("code");
    if (body.raison_sociale !== undefined) changedFields.push("raison_sociale");
    if (body.matricule_fiscal !== undefined) changedFields.push("matricule_fiscal");
    if (body.registre_rne !== undefined) changedFields.push("registre_rne");
    if (body.categorie_fournisseur !== undefined) changedFields.push("categorie_fournisseur");
    if (body.regime_tva !== undefined) changedFields.push("regime_tva");
    if (body.delai_paiement_jours !== undefined) changedFields.push("delai_paiement_jours");
    if (body.devise_defaut !== undefined) changedFields.push("devise_defaut");
    if (body.modalite_paiement_id !== undefined) changedFields.push("modalite_paiement_id");
    if (body.email !== undefined) changedFields.push("email");
    if (body.telephone !== undefined) changedFields.push("telephone");
    if (body.adresse !== undefined) changedFields.push("adresse");
    if (body.ville !== undefined) changedFields.push("ville");
    if (body.code_postal !== undefined) changedFields.push("code_postal");
    if (body.pays !== undefined) changedFields.push("pays");
    if (body.notes !== undefined) changedFields.push("notes");
    if (body.contacts_json !== undefined) changedFields.push("contacts_json");

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(body.code !== undefined ? { code: nextCode } : {}),
      ...(body.raison_sociale !== undefined ? { raison_sociale: body.raison_sociale.trim() } : {}),
      ...(body.matricule_fiscal !== undefined ? { matricule_fiscal: nextMf } : {}),
      ...(body.registre_rne !== undefined
        ? { registre_rne: normalizeNullableString(body.registre_rne) }
        : {}),
      ...(body.categorie_fournisseur !== undefined
        ? { categorie_fournisseur: body.categorie_fournisseur }
        : {}),
      ...(body.regime_tva !== undefined ? { regime_tva: body.regime_tva } : {}),
      ...(body.delai_paiement_jours !== undefined
        ? { delai_paiement_jours: body.delai_paiement_jours }
        : {}),
      ...(body.devise_defaut !== undefined ? { devise_defaut: body.devise_defaut } : {}),
      ...(body.modalite_paiement_id !== undefined
        ? { modalite_paiement_id: body.modalite_paiement_id }
        : {}),
      ...(body.email !== undefined ? { email: normalizeNullableString(body.email) } : {}),
      ...(body.telephone !== undefined
        ? { telephone: normalizeNullableString(body.telephone) }
        : {}),
      ...(body.adresse !== undefined ? { adresse: normalizeNullableString(body.adresse) } : {}),
      ...(body.ville !== undefined ? { ville: normalizeNullableString(body.ville) } : {}),
      ...(body.code_postal !== undefined
        ? { code_postal: normalizeNullableString(body.code_postal) }
        : {}),
      ...(body.pays !== undefined ? { pays: normalizeNullableString(body.pays) } : {}),
      ...(body.notes !== undefined ? { notes: normalizeNullableString(body.notes) } : {}),
      ...(body.contacts_json !== undefined ? { contacts_json: body.contacts_json } : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Supplier was modified by another request"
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
          entity_type: "SUPPLIER",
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
    ctx: SupplierActorContext,
    id: string,
    body: UpdateSupplierStatusBody
  ): Promise<SupplierDto> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-FRN-NOT-FOUND", "Supplier not found");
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
        "Supplier was modified by another request"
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
          entity_type: "SUPPLIER",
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
