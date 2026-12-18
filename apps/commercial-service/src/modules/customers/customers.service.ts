import crypto from "node:crypto";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import type {
  CustomerCategorySummary,
  CustomerPaymentTermSummary,
  CustomerRecord,
  CustomerSectorSummary,
  CustomersRepository
} from "./customers.repository.js";
import type {
  CreateCustomerBody,
  ListCustomersQuery,
  UpdateCustomerBody,
  UpdateCustomerStatusBody
} from "./customers.schema.js";

const TN_MF_REGEX = /^[0-9]{7}[A-Z]?\/[A-Z]\/[A-Z]\/[0-9]{3}$/;
const TN_CIN_REGEX = /^[0-9]{8}$/;

export interface CustomerActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface CustomerDto {
  id: string;
  tenant_id: string;
  code_client: string;
  raison_sociale: string;
  type_client: "MORALE" | "PHYSIQUE" | "ADMINISTRATION_PUBLIQUE";
  matricule_fiscal: string;
  registre_rne: string | null;
  email_facturation: string;
  telephone: string;
  adresse: string;
  categorie_client_id: string;
  categorie_client: CustomerCategorySummary;
  niveau_risque: "SOLVABLE" | "MOYENNEMENT_SOLVABLE" | "A_RISQUE" | "PONCTUEL";
  secteur_zone_id: string;
  secteur_zone: CustomerSectorSummary;
  commercial_user_id: string;
  modalite_paiement_id: string | null;
  modalite_paiement: CustomerPaymentTermSummary | null;
  encours_autorise_tnd: string;
  encours_consomme_tnd: string;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  vat_suspension_valid_from: string | null;
  vat_suspension_valid_until: string | null;
  statut: "ACTIF" | "INACTIF" | "BLOQUE_RECOUVREMENT" | "CONTENTIEUX";
  version_lock: number;
}

export interface PaginationMetaDto {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface CustomerListResponseDto {
  data: CustomerDto[];
  meta: PaginationMetaDto;
}

export function validateTunisianTaxId(
  typeClient: "MORALE" | "PHYSIQUE" | "ADMINISTRATION_PUBLIQUE",
  normalizedMf: string
): void {
  if (typeClient === "PHYSIQUE") {
    if (!TN_CIN_REGEX.test(normalizedMf) && !TN_MF_REGEX.test(normalizedMf)) {
      throw new AppError(
        400,
        "ERR-CLI-INVALID-MF",
        "Physical person tax ID must be an 8-digit Tunisian CIN or a valid Tunisian Matricule Fiscal"
      );
    }
    return;
  }

  if (!TN_MF_REGEX.test(normalizedMf)) {
    throw new AppError(
      400,
      "ERR-CLI-INVALID-MF",
      "Matricule Fiscal must match Tunisian format (e.g. 1234567/A/M/000 or 1245789A/A/M/000)"
    );
  }
}

export function validateVatSuspension(input: {
  exonere_tva: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_valid_from: string | null;
  vat_suspension_valid_until: string | null;
}): void {
  if (input.exonere_tva) {
    if (
      !input.vat_suspension_cert_number ||
      input.vat_suspension_cert_number.trim().length === 0 ||
      !input.vat_suspension_valid_from ||
      !input.vat_suspension_valid_until
    ) {
      throw new AppError(
        400,
        "ERR-CLI-VAT-SUSPENSION",
        "VAT suspension requires certificate number, valid_from and valid_until dates"
      );
    }
  }

  if (
    input.vat_suspension_valid_from &&
    input.vat_suspension_valid_until &&
    input.vat_suspension_valid_from > input.vat_suspension_valid_until
  ) {
    throw new AppError(
      400,
      "ERR-CLI-VAT-SUSPENSION",
      "vat_suspension_valid_until must be on or after vat_suspension_valid_from"
    );
  }
}

function toDto(record: CustomerRecord): CustomerDto {
  return {
    id: record.id,
    tenant_id: record.tenant_id,
    code_client: record.code_client,
    raison_sociale: record.raison_sociale,
    type_client: record.type_client,
    matricule_fiscal: record.matricule_fiscal,
    registre_rne: record.registre_rne,
    email_facturation: record.email_facturation,
    telephone: record.telephone,
    adresse: record.adresse,
    categorie_client_id: record.categorie_client_id,
    categorie_client: record.categorie_client,
    niveau_risque: record.niveau_risque,
    secteur_zone_id: record.secteur_zone_id,
    secteur_zone: record.secteur_zone,
    commercial_user_id: record.commercial_user_id,
    modalite_paiement_id: record.modalite_paiement_id,
    modalite_paiement: record.modalite_paiement,
    encours_autorise_tnd: record.encours_autorise_tnd,
    encours_consomme_tnd: record.encours_consomme_tnd,
    exonere_tva: record.exonere_tva,
    fodec_exempt: record.fodec_exempt,
    stamp_duty_exempt: record.stamp_duty_exempt,
    vat_suspension_cert_number: record.vat_suspension_cert_number,
    vat_suspension_po_ref: record.vat_suspension_po_ref,
    vat_suspension_valid_from: record.vat_suspension_valid_from,
    vat_suspension_valid_until: record.vat_suspension_valid_until,
    statut: record.statut,
    version_lock: record.version_lock
  };
}

export class CustomersService {
  constructor(
    private readonly repository: CustomersRepository,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: CustomerActorContext,
    query: ListCustomersQuery = { page: 1, limit: 20 }
  ): Promise<CustomerListResponseDto> {
    const search = query.search ?? query.q;
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const result = await this.repository.findManyByTenant(ctx.tenantId, {
      ...(search ? { search } : {}),
      ...(query.categorie_client_id ? { categorie_client_id: query.categorie_client_id } : {}),
      ...(query.secteur_zone_id ? { secteur_zone_id: query.secteur_zone_id } : {}),
      ...(query.niveau_risque ? { niveau_risque: query.niveau_risque } : {}),
      ...(query.statut ? { statut: query.statut } : {}),
      page,
      limit
    });

    const totalPages = Math.max(1, Math.ceil(result.total / limit));
    return {
      data: result.items.map(toDto),
      meta: {
        page,
        limit,
        total: result.total,
        total_pages: totalPages
      }
    };
  }

  async getById(ctx: CustomerActorContext, id: string): Promise<CustomerDto> {
    const record = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!record) {
      throw new AppError(404, "NOT_FOUND", "Customer not found");
    }
    return toDto(record);
  }

  async create(ctx: CustomerActorContext, body: CreateCustomerBody): Promise<CustomerDto> {
    const normalizedMf = body.matricule_fiscal.trim().toUpperCase();
    validateTunisianTaxId(body.type_client, normalizedMf);

    const certNumber =
      body.vat_suspension_cert_number !== undefined && body.vat_suspension_cert_number !== null
        ? body.vat_suspension_cert_number.trim() || null
        : null;
    const poRef =
      body.vat_suspension_po_ref !== undefined && body.vat_suspension_po_ref !== null
        ? body.vat_suspension_po_ref.trim() || null
        : null;
    const validFrom = body.vat_suspension_valid_from ?? null;
    const validUntil = body.vat_suspension_valid_until ?? null;

    validateVatSuspension({
      exonere_tva: body.exonere_tva,
      vat_suspension_cert_number: certNumber,
      vat_suspension_valid_from: validFrom,
      vat_suspension_valid_until: validUntil
    });

    // Validate tenant-scoped foreign keys
    const category = await this.repository.findCategoryByIdAndTenant(
      ctx.tenantId,
      body.categorie_client_id
    );
    if (!category) {
      throw new AppError(404, "NOT_FOUND", "Customer category not found");
    }
    if (category.statut !== "ACTIF") {
      throw new AppError(400, "ERR-CLI-INVALID-CATEGORY", "Customer category must be active");
    }

    const sector = await this.repository.findSectorByIdAndTenant(
      ctx.tenantId,
      body.secteur_zone_id
    );
    if (!sector) {
      throw new AppError(404, "NOT_FOUND", "Sector / zone not found");
    }
    if (sector.statut !== "ACTIF") {
      throw new AppError(400, "ERR-CLI-INVALID-SECTOR", "Sector / zone must be active");
    }

    const modaliteId = body.modalite_paiement_id ?? null;
    if (modaliteId) {
      const paymentTerm = await this.repository.findPaymentTermByIdAndTenant(
        ctx.tenantId,
        modaliteId
      );
      if (!paymentTerm) {
        throw new AppError(404, "NOT_FOUND", "Payment term not found");
      }
      if (paymentTerm.statut !== "ACTIF") {
        throw new AppError(400, "ERR-CLI-INVALID-PAYMENT-TERM", "Payment term must be active");
      }
    }

    // Active MF uniqueness within tenant (ERR-CLI-001)
    const duplicateMf = await this.repository.findActiveByMatriculeFiscalAndTenant(
      ctx.tenantId,
      normalizedMf
    );
    if (duplicateMf) {
      throw new AppError(
        409,
        "ERR-CLI-001",
        `An active customer with Matricule Fiscal "${normalizedMf}" already exists`
      );
    }

    // Code client: provided or auto-generated (CL-00001, ...)
    const codeClient = body.code_client
      ? body.code_client.trim().toUpperCase()
      : await this.repository.findNextAutoCodeClient(ctx.tenantId);

    const duplicateCode = await this.repository.findByCodeAndTenant(ctx.tenantId, codeClient);
    if (duplicateCode) {
      throw new AppError(
        409,
        "ERR-CLI-CODE-DUPLICATE",
        `Customer code "${codeClient}" already exists`
      );
    }

    // Inherit defaults from customer category if omitted
    const niveauRisque = body.niveau_risque ?? category.niveau_risque;
    const encoursAutoriseTnd = body.encours_autorise_tnd ?? category.encours_defaut_tnd;

    const created = await this.repository.create(ctx.tenantId, {
      code_client: codeClient,
      raison_sociale: body.raison_sociale.trim(),
      type_client: body.type_client,
      matricule_fiscal: normalizedMf,
      registre_rne:
        body.registre_rne !== undefined && body.registre_rne !== null
          ? body.registre_rne.trim() || null
          : null,
      email_facturation: body.email_facturation.trim().toLowerCase(),
      telephone: body.telephone.trim(),
      adresse: body.adresse.trim(),
      categorie_client_id: body.categorie_client_id,
      niveau_risque: niveauRisque,
      secteur_zone_id: body.secteur_zone_id,
      commercial_user_id: body.commercial_user_id,
      modalite_paiement_id: modaliteId,
      encours_autorise_tnd: encoursAutoriseTnd,
      exonere_tva: body.exonere_tva,
      fodec_exempt: body.fodec_exempt,
      stamp_duty_exempt: body.stamp_duty_exempt,
      vat_suspension_cert_number: certNumber,
      vat_suspension_po_ref: poRef,
      vat_suspension_valid_from: validFrom,
      vat_suspension_valid_until: validUntil,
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
        entity_type: "CUSTOMER",
        entity_id: created.id,
        code: created.code_client,
        summary: {
          raison_sociale: created.raison_sociale,
          matricule_fiscal: created.matricule_fiscal,
          categorie_client_id: created.categorie_client_id,
          exonere_tva: created.exonere_tva
        }
      }
    });

    return toDto(created);
  }

  async update(
    ctx: CustomerActorContext,
    id: string,
    body: UpdateCustomerBody
  ): Promise<CustomerDto> {
    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Customer not found");
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Customer was modified by another request"
      );
    }

    const nextType = body.type_client ?? existing.type_client;
    const nextMf =
      body.matricule_fiscal !== undefined
        ? body.matricule_fiscal.trim().toUpperCase()
        : existing.matricule_fiscal;
    validateTunisianTaxId(nextType, nextMf);

    if (existing.statut !== "INACTIF" && nextMf !== existing.matricule_fiscal) {
      const duplicateMf = await this.repository.findActiveByMatriculeFiscalAndTenant(
        ctx.tenantId,
        nextMf,
        existing.id
      );
      if (duplicateMf) {
        throw new AppError(
          409,
          "ERR-CLI-001",
          `An active customer with Matricule Fiscal "${nextMf}" already exists`
        );
      }
    }

    const nextExonereTva = body.exonere_tva ?? existing.exonere_tva;
    const nextCertNumber =
      body.vat_suspension_cert_number === undefined
        ? existing.vat_suspension_cert_number
        : body.vat_suspension_cert_number === null
          ? null
          : body.vat_suspension_cert_number.trim() || null;
    const nextPoRef =
      body.vat_suspension_po_ref === undefined
        ? existing.vat_suspension_po_ref
        : body.vat_suspension_po_ref === null
          ? null
          : body.vat_suspension_po_ref.trim() || null;
    const nextValidFrom =
      body.vat_suspension_valid_from === undefined
        ? existing.vat_suspension_valid_from
        : body.vat_suspension_valid_from;
    const nextValidUntil =
      body.vat_suspension_valid_until === undefined
        ? existing.vat_suspension_valid_until
        : body.vat_suspension_valid_until;

    validateVatSuspension({
      exonere_tva: nextExonereTva,
      vat_suspension_cert_number: nextCertNumber,
      vat_suspension_valid_from: nextValidFrom,
      vat_suspension_valid_until: nextValidUntil
    });

    if (
      body.categorie_client_id !== undefined &&
      body.categorie_client_id !== existing.categorie_client_id
    ) {
      const category = await this.repository.findCategoryByIdAndTenant(
        ctx.tenantId,
        body.categorie_client_id
      );
      if (!category) {
        throw new AppError(404, "NOT_FOUND", "Customer category not found");
      }
      if (category.statut !== "ACTIF") {
        throw new AppError(400, "ERR-CLI-INVALID-CATEGORY", "Customer category must be active");
      }
    }

    if (
      body.secteur_zone_id !== undefined &&
      body.secteur_zone_id !== existing.secteur_zone_id
    ) {
      const sector = await this.repository.findSectorByIdAndTenant(
        ctx.tenantId,
        body.secteur_zone_id
      );
      if (!sector) {
        throw new AppError(404, "NOT_FOUND", "Sector / zone not found");
      }
      if (sector.statut !== "ACTIF") {
        throw new AppError(400, "ERR-CLI-INVALID-SECTOR", "Sector / zone must be active");
      }
    }

    if (
      body.modalite_paiement_id !== undefined &&
      body.modalite_paiement_id !== null &&
      body.modalite_paiement_id !== existing.modalite_paiement_id
    ) {
      const paymentTerm = await this.repository.findPaymentTermByIdAndTenant(
        ctx.tenantId,
        body.modalite_paiement_id
      );
      if (!paymentTerm) {
        throw new AppError(404, "NOT_FOUND", "Payment term not found");
      }
      if (paymentTerm.statut !== "ACTIF") {
        throw new AppError(400, "ERR-CLI-INVALID-PAYMENT-TERM", "Payment term must be active");
      }
    }

    const normalizedRne =
      body.registre_rne === undefined
        ? undefined
        : body.registre_rne === null
          ? null
          : body.registre_rne.trim() || null;

    const changedFields: string[] = [];
    if (body.raison_sociale !== undefined && body.raison_sociale.trim() !== existing.raison_sociale) {
      changedFields.push("raison_sociale");
    }
    if (body.type_client !== undefined && body.type_client !== existing.type_client) {
      changedFields.push("type_client");
    }
    if (body.matricule_fiscal !== undefined && nextMf !== existing.matricule_fiscal) {
      changedFields.push("matricule_fiscal");
    }
    if (normalizedRne !== undefined && normalizedRne !== existing.registre_rne) {
      changedFields.push("registre_rne");
    }
    if (
      body.email_facturation !== undefined &&
      body.email_facturation.trim().toLowerCase() !== existing.email_facturation
    ) {
      changedFields.push("email_facturation");
    }
    if (body.telephone !== undefined && body.telephone.trim() !== existing.telephone) {
      changedFields.push("telephone");
    }
    if (body.adresse !== undefined && body.adresse.trim() !== existing.adresse) {
      changedFields.push("adresse");
    }
    if (
      body.categorie_client_id !== undefined &&
      body.categorie_client_id !== existing.categorie_client_id
    ) {
      changedFields.push("categorie_client_id");
    }
    if (body.niveau_risque !== undefined && body.niveau_risque !== existing.niveau_risque) {
      changedFields.push("niveau_risque");
    }
    if (body.secteur_zone_id !== undefined && body.secteur_zone_id !== existing.secteur_zone_id) {
      changedFields.push("secteur_zone_id");
    }
    if (
      body.commercial_user_id !== undefined &&
      body.commercial_user_id !== existing.commercial_user_id
    ) {
      changedFields.push("commercial_user_id");
    }
    if (
      body.modalite_paiement_id !== undefined &&
      body.modalite_paiement_id !== existing.modalite_paiement_id
    ) {
      changedFields.push("modalite_paiement_id");
    }
    if (
      body.encours_autorise_tnd !== undefined &&
      body.encours_autorise_tnd !== existing.encours_autorise_tnd
    ) {
      changedFields.push("encours_autorise_tnd");
    }
    if (body.exonere_tva !== undefined && body.exonere_tva !== existing.exonere_tva) {
      changedFields.push("exonere_tva");
    }
    if (body.fodec_exempt !== undefined && body.fodec_exempt !== existing.fodec_exempt) {
      changedFields.push("fodec_exempt");
    }
    if (
      body.stamp_duty_exempt !== undefined &&
      body.stamp_duty_exempt !== existing.stamp_duty_exempt
    ) {
      changedFields.push("stamp_duty_exempt");
    }
    if (
      body.vat_suspension_cert_number !== undefined &&
      nextCertNumber !== existing.vat_suspension_cert_number
    ) {
      changedFields.push("vat_suspension_cert_number");
    }
    if (body.vat_suspension_po_ref !== undefined && nextPoRef !== existing.vat_suspension_po_ref) {
      changedFields.push("vat_suspension_po_ref");
    }
    if (
      body.vat_suspension_valid_from !== undefined &&
      nextValidFrom !== existing.vat_suspension_valid_from
    ) {
      changedFields.push("vat_suspension_valid_from");
    }
    if (
      body.vat_suspension_valid_until !== undefined &&
      nextValidUntil !== existing.vat_suspension_valid_until
    ) {
      changedFields.push("vat_suspension_valid_until");
    }

    const updated = await this.repository.update(ctx.tenantId, id, {
      ...(body.raison_sociale !== undefined ? { raison_sociale: body.raison_sociale.trim() } : {}),
      ...(body.type_client !== undefined ? { type_client: body.type_client } : {}),
      ...(body.matricule_fiscal !== undefined ? { matricule_fiscal: nextMf } : {}),
      ...(normalizedRne !== undefined ? { registre_rne: normalizedRne } : {}),
      ...(body.email_facturation !== undefined
        ? { email_facturation: body.email_facturation.trim().toLowerCase() }
        : {}),
      ...(body.telephone !== undefined ? { telephone: body.telephone.trim() } : {}),
      ...(body.adresse !== undefined ? { adresse: body.adresse.trim() } : {}),
      ...(body.categorie_client_id !== undefined
        ? { categorie_client_id: body.categorie_client_id }
        : {}),
      ...(body.niveau_risque !== undefined ? { niveau_risque: body.niveau_risque } : {}),
      ...(body.secteur_zone_id !== undefined ? { secteur_zone_id: body.secteur_zone_id } : {}),
      ...(body.commercial_user_id !== undefined
        ? { commercial_user_id: body.commercial_user_id }
        : {}),
      ...(body.modalite_paiement_id !== undefined
        ? { modalite_paiement_id: body.modalite_paiement_id }
        : {}),
      ...(body.encours_autorise_tnd !== undefined
        ? { encours_autorise_tnd: body.encours_autorise_tnd }
        : {}),
      ...(body.exonere_tva !== undefined ? { exonere_tva: body.exonere_tva } : {}),
      ...(body.fodec_exempt !== undefined ? { fodec_exempt: body.fodec_exempt } : {}),
      ...(body.stamp_duty_exempt !== undefined
        ? { stamp_duty_exempt: body.stamp_duty_exempt }
        : {}),
      ...(body.vat_suspension_cert_number !== undefined
        ? { vat_suspension_cert_number: nextCertNumber }
        : {}),
      ...(body.vat_suspension_po_ref !== undefined ? { vat_suspension_po_ref: nextPoRef } : {}),
      ...(body.vat_suspension_valid_from !== undefined
        ? { vat_suspension_valid_from: nextValidFrom }
        : {}),
      ...(body.vat_suspension_valid_until !== undefined
        ? { vat_suspension_valid_until: nextValidUntil }
        : {}),
      updated_by: ctx.userId,
      ...(body.version_lock !== undefined ? { expected_version_lock: body.version_lock } : {})
    });

    if (!updated) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Customer was modified by another request"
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
          entity_type: "CUSTOMER",
          entity_id: updated.id,
          code: updated.code_client,
          changed_fields: changedFields,
          version_lock: updated.version_lock
        }
      });
    }

    return toDto(updated);
  }

  async updateStatus(
    ctx: CustomerActorContext,
    id: string,
    body: UpdateCustomerStatusBody
  ): Promise<CustomerDto> {
    if (body.statut === "BLOQUE_RECOUVREMENT" || body.statut === "CONTENTIEUX") {
      throw new AppError(
        403,
        "ERR-CLI-STATUS-WORKFLOW-ONLY",
        "BLOQUE_RECOUVREMENT and CONTENTIEUX statuses can only be managed by recovery/litigation workflows"
      );
    }

    const existing = await this.repository.findByIdAndTenant(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Customer not found");
    }

    if (existing.statut === "BLOQUE_RECOUVREMENT" || existing.statut === "CONTENTIEUX") {
      throw new AppError(
        403,
        "ERR-CLI-STATUS-WORKFLOW-ONLY",
        "Cannot change status of a customer currently in BLOQUE_RECOUVREMENT or CONTENTIEUX via CRUD"
      );
    }

    if (body.version_lock !== undefined && existing.version_lock !== body.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Customer was modified by another request"
      );
    }

    // Re-activating an INACTIF customer requires checking active MF uniqueness
    if (existing.statut === "INACTIF" && body.statut === "ACTIF") {
      const duplicateMf = await this.repository.findActiveByMatriculeFiscalAndTenant(
        ctx.tenantId,
        existing.matricule_fiscal,
        existing.id
      );
      if (duplicateMf) {
        throw new AppError(
          409,
          "ERR-CLI-001",
          `An active customer with Matricule Fiscal "${existing.matricule_fiscal}" already exists`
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
        "Customer was modified by another request"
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
          entity_type: "CUSTOMER",
          entity_id: updated.id,
          code: updated.code_client,
          previous_status: existing.statut,
          new_status: updated.statut
        }
      });
    }

    return toDto(updated);
  }
}
