import type {
  ActiveStatus,
  CustomerStatus,
  CustomerType,
  Prisma,
  PrismaClient,
  RiskLevel
} from "../../generated/prisma/index.js";

export interface CustomerCategorySummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  niveau_risque: RiskLevel;
  encours_defaut_tnd: string;
  statut: ActiveStatus;
}

export interface CustomerSectorSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

export interface CustomerPaymentTermSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  statut: ActiveStatus;
}

export interface CustomerRecord {
  id: string;
  tenant_id: string;
  code_client: string;
  raison_sociale: string;
  type_client: CustomerType;
  matricule_fiscal: string;
  registre_rne: string | null;
  email_facturation: string;
  telephone: string;
  adresse: string;
  categorie_client_id: string;
  categorie_client: CustomerCategorySummary;
  niveau_risque: RiskLevel;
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
  statut: CustomerStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface ListCustomersFilter {
  search?: string;
  categorie_client_id?: string;
  secteur_zone_id?: string;
  niveau_risque?: RiskLevel;
  statut?: CustomerStatus;
  page: number;
  limit: number;
}

export interface PaginatedCustomersResult {
  items: CustomerRecord[];
  total: number;
}

export interface CreateCustomerRepoInput {
  code_client: string;
  raison_sociale: string;
  type_client: CustomerType;
  matricule_fiscal: string;
  registre_rne: string | null;
  email_facturation: string;
  telephone: string;
  adresse: string;
  categorie_client_id: string;
  niveau_risque: RiskLevel;
  secteur_zone_id: string;
  commercial_user_id: string;
  modalite_paiement_id: string | null;
  encours_autorise_tnd: string;
  exonere_tva: boolean;
  fodec_exempt: boolean;
  stamp_duty_exempt: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  vat_suspension_valid_from: string | null;
  vat_suspension_valid_until: string | null;
  created_by: string;
}

export interface UpdateCustomerRepoInput {
  raison_sociale?: string;
  type_client?: CustomerType;
  matricule_fiscal?: string;
  registre_rne?: string | null;
  email_facturation?: string;
  telephone?: string;
  adresse?: string;
  categorie_client_id?: string;
  niveau_risque?: RiskLevel;
  secteur_zone_id?: string;
  commercial_user_id?: string;
  modalite_paiement_id?: string | null;
  encours_autorise_tnd?: string;
  exonere_tva?: boolean;
  fodec_exempt?: boolean;
  stamp_duty_exempt?: boolean;
  vat_suspension_cert_number?: string | null;
  vat_suspension_po_ref?: string | null;
  vat_suspension_valid_from?: string | null;
  vat_suspension_valid_until?: string | null;
  updated_by: string;
  expected_version_lock?: number;
}

export interface CustomersRepository {
  findManyByTenant(
    tenantId: string,
    filter: ListCustomersFilter
  ): Promise<PaginatedCustomersResult>;
  findByIdAndTenant(tenantId: string, id: string): Promise<CustomerRecord | null>;
  findByCodeAndTenant(tenantId: string, normalizedCode: string): Promise<{ id: string } | null>;
  findActiveByMatriculeFiscalAndTenant(
    tenantId: string,
    normalizedMf: string,
    excludeId?: string
  ): Promise<{ id: string } | null>;
  findNextAutoCodeClient(tenantId: string): Promise<string>;
  findCategoryByIdAndTenant(
    tenantId: string,
    categoryId: string
  ): Promise<CustomerCategorySummary | null>;
  findSectorByIdAndTenant(
    tenantId: string,
    sectorId: string
  ): Promise<CustomerSectorSummary | null>;
  findPaymentTermByIdAndTenant(
    tenantId: string,
    paymentTermId: string
  ): Promise<CustomerPaymentTermSummary | null>;
  create(tenantId: string, input: CreateCustomerRepoInput): Promise<CustomerRecord>;
  update(
    tenantId: string,
    id: string,
    input: UpdateCustomerRepoInput
  ): Promise<CustomerRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: CustomerStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<CustomerRecord | null>;
}

const CUSTOMER_INCLUDE = {
  categorie_client: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true,
      niveau_risque: true,
      encours_defaut_tnd: true,
      statut: true
    }
  },
  secteur_zone: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true,
      statut: true
    }
  },
  modalite_paiement: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true,
      statut: true
    }
  }
};

type PrismaCustomerRow = Prisma.CustomerGetPayload<{
  include: typeof CUSTOMER_INCLUDE;
}>;

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDateOnlyUtc(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function mapCustomer(row: PrismaCustomerRow): CustomerRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code_client: row.code_client,
    raison_sociale: row.raison_sociale,
    type_client: row.type_client,
    matricule_fiscal: row.matricule_fiscal,
    registre_rne: row.registre_rne,
    email_facturation: row.email_facturation,
    telephone: row.telephone,
    adresse: row.adresse,
    categorie_client_id: row.categorie_client_id,
    categorie_client: {
      id: row.categorie_client.id,
      code: row.categorie_client.code,
      libelle_fr: row.categorie_client.libelle_fr,
      libelle_ar: row.categorie_client.libelle_ar,
      niveau_risque: row.categorie_client.niveau_risque,
      encours_defaut_tnd: row.categorie_client.encours_defaut_tnd.toFixed(3),
      statut: row.categorie_client.statut
    },
    niveau_risque: row.niveau_risque,
    secteur_zone_id: row.secteur_zone_id,
    secteur_zone: {
      id: row.secteur_zone.id,
      code: row.secteur_zone.code,
      libelle_fr: row.secteur_zone.libelle_fr,
      libelle_ar: row.secteur_zone.libelle_ar,
      statut: row.secteur_zone.statut
    },
    commercial_user_id: row.commercial_user_id,
    modalite_paiement_id: row.modalite_paiement_id,
    modalite_paiement: row.modalite_paiement
      ? {
          id: row.modalite_paiement.id,
          code: row.modalite_paiement.code,
          libelle_fr: row.modalite_paiement.libelle_fr,
          libelle_ar: row.modalite_paiement.libelle_ar,
          statut: row.modalite_paiement.statut
        }
      : null,
    encours_autorise_tnd: row.encours_autorise_tnd.toFixed(3),
    encours_consomme_tnd: row.encours_consomme_tnd.toFixed(3),
    exonere_tva: row.exonere_tva,
    fodec_exempt: row.fodec_exempt,
    stamp_duty_exempt: row.stamp_duty_exempt,
    vat_suspension_cert_number: row.vat_suspension_cert_number,
    vat_suspension_po_ref: row.vat_suspension_po_ref,
    vat_suspension_valid_from: row.vat_suspension_valid_from
      ? formatDateOnly(row.vat_suspension_valid_from)
      : null,
    vat_suspension_valid_until: row.vat_suspension_valid_until
      ? formatDateOnly(row.vat_suspension_valid_until)
      : null,
    statut: row.statut,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export class PrismaCustomersRepository implements CustomersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(
    tenantId: string,
    filter: ListCustomersFilter
  ): Promise<PaginatedCustomersResult> {
    const search = filter.search?.trim();
    const where: Prisma.CustomerWhereInput = {
      tenant_id: tenantId,
      ...(filter.categorie_client_id ? { categorie_client_id: filter.categorie_client_id } : {}),
      ...(filter.secteur_zone_id ? { secteur_zone_id: filter.secteur_zone_id } : {}),
      ...(filter.niveau_risque ? { niveau_risque: filter.niveau_risque } : {}),
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(search
        ? {
            OR: [
              { code_client: { contains: search, mode: "insensitive" } },
              { raison_sociale: { contains: search, mode: "insensitive" } },
              { matricule_fiscal: { contains: search, mode: "insensitive" } },
              { email_facturation: { contains: search, mode: "insensitive" } },
              { telephone: { contains: search, mode: "insensitive" } }
            ]
          }
        : {})
    };

    const skip = (filter.page - 1) * filter.limit;
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        include: CUSTOMER_INCLUDE,
        orderBy: [{ code_client: "asc" }],
        skip,
        take: filter.limit
      })
    ]);

    return {
      items: rows.map(mapCustomer),
      total
    };
  }

  async findByIdAndTenant(tenantId: string, id: string): Promise<CustomerRecord | null> {
    const row = await this.prisma.customer.findFirst({
      where: { id, tenant_id: tenantId },
      include: CUSTOMER_INCLUDE
    });
    return row ? mapCustomer(row) : null;
  }

  async findByCodeAndTenant(
    tenantId: string,
    normalizedCode: string
  ): Promise<{ id: string } | null> {
    return this.prisma.customer.findFirst({
      where: { tenant_id: tenantId, code_client: normalizedCode },
      select: { id: true }
    });
  }

  async findActiveByMatriculeFiscalAndTenant(
    tenantId: string,
    normalizedMf: string,
    excludeId?: string
  ): Promise<{ id: string } | null> {
    return this.prisma.customer.findFirst({
      where: {
        tenant_id: tenantId,
        matricule_fiscal: normalizedMf,
        statut: { not: "INACTIF" },
        ...(excludeId ? { id: { not: excludeId } } : {})
      },
      select: { id: true }
    });
  }

  async findNextAutoCodeClient(tenantId: string): Promise<string> {
    const rows = await this.prisma.customer.findMany({
      where: {
        tenant_id: tenantId,
        code_client: { startsWith: "CL-" }
      },
      select: { code_client: true }
    });

    let maxNum = 0;
    for (const row of rows) {
      const match = /^CL-(\d+)$/.exec(row.code_client);
      if (match?.[1]) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }

    return `CL-${String(maxNum + 1).padStart(5, "0")}`;
  }

  async findCategoryByIdAndTenant(
    tenantId: string,
    categoryId: string
  ): Promise<CustomerCategorySummary | null> {
    const row = await this.prisma.customerCategory.findFirst({
      where: { id: categoryId, tenant_id: tenantId },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        niveau_risque: true,
        encours_defaut_tnd: true,
        statut: true
      }
    });
    if (!row) return null;
    return {
      ...row,
      encours_defaut_tnd: row.encours_defaut_tnd.toFixed(3)
    };
  }

  async findSectorByIdAndTenant(
    tenantId: string,
    sectorId: string
  ): Promise<CustomerSectorSummary | null> {
    return this.prisma.sectorZone.findFirst({
      where: { id: sectorId, tenant_id: tenantId },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        statut: true
      }
    });
  }

  async findPaymentTermByIdAndTenant(
    tenantId: string,
    paymentTermId: string
  ): Promise<CustomerPaymentTermSummary | null> {
    return this.prisma.paymentTerm.findFirst({
      where: { id: paymentTermId, tenant_id: tenantId },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        statut: true
      }
    });
  }

  async create(tenantId: string, input: CreateCustomerRepoInput): Promise<CustomerRecord> {
    const created = await this.prisma.customer.create({
      data: {
        tenant_id: tenantId,
        code_client: input.code_client,
        raison_sociale: input.raison_sociale,
        type_client: input.type_client,
        matricule_fiscal: input.matricule_fiscal,
        registre_rne: input.registre_rne,
        email_facturation: input.email_facturation,
        telephone: input.telephone,
        adresse: input.adresse,
        categorie_client_id: input.categorie_client_id,
        niveau_risque: input.niveau_risque,
        secteur_zone_id: input.secteur_zone_id,
        commercial_user_id: input.commercial_user_id,
        modalite_paiement_id: input.modalite_paiement_id,
        encours_autorise_tnd: input.encours_autorise_tnd,
        encours_consomme_tnd: "0.000",
        exonere_tva: input.exonere_tva,
        fodec_exempt: input.fodec_exempt,
        stamp_duty_exempt: input.stamp_duty_exempt,
        vat_suspension_cert_number: input.vat_suspension_cert_number,
        vat_suspension_po_ref: input.vat_suspension_po_ref,
        vat_suspension_valid_from: input.vat_suspension_valid_from
          ? parseDateOnlyUtc(input.vat_suspension_valid_from)
          : null,
        vat_suspension_valid_until: input.vat_suspension_valid_until
          ? parseDateOnlyUtc(input.vat_suspension_valid_until)
          : null,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      },
      include: CUSTOMER_INCLUDE
    });
    return mapCustomer(created);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateCustomerRepoInput
  ): Promise<CustomerRecord | null> {
    const res = await this.prisma.customer.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(input.expected_version_lock !== undefined
          ? { version_lock: input.expected_version_lock }
          : {})
      },
      data: {
        ...(input.raison_sociale !== undefined ? { raison_sociale: input.raison_sociale } : {}),
        ...(input.type_client !== undefined ? { type_client: input.type_client } : {}),
        ...(input.matricule_fiscal !== undefined
          ? { matricule_fiscal: input.matricule_fiscal }
          : {}),
        ...(input.registre_rne !== undefined ? { registre_rne: input.registre_rne } : {}),
        ...(input.email_facturation !== undefined
          ? { email_facturation: input.email_facturation }
          : {}),
        ...(input.telephone !== undefined ? { telephone: input.telephone } : {}),
        ...(input.adresse !== undefined ? { adresse: input.adresse } : {}),
        ...(input.categorie_client_id !== undefined
          ? { categorie_client_id: input.categorie_client_id }
          : {}),
        ...(input.niveau_risque !== undefined ? { niveau_risque: input.niveau_risque } : {}),
        ...(input.secteur_zone_id !== undefined
          ? { secteur_zone_id: input.secteur_zone_id }
          : {}),
        ...(input.commercial_user_id !== undefined
          ? { commercial_user_id: input.commercial_user_id }
          : {}),
        ...(input.modalite_paiement_id !== undefined
          ? { modalite_paiement_id: input.modalite_paiement_id }
          : {}),
        ...(input.encours_autorise_tnd !== undefined
          ? { encours_autorise_tnd: input.encours_autorise_tnd }
          : {}),
        ...(input.exonere_tva !== undefined ? { exonere_tva: input.exonere_tva } : {}),
        ...(input.fodec_exempt !== undefined ? { fodec_exempt: input.fodec_exempt } : {}),
        ...(input.stamp_duty_exempt !== undefined
          ? { stamp_duty_exempt: input.stamp_duty_exempt }
          : {}),
        ...(input.vat_suspension_cert_number !== undefined
          ? { vat_suspension_cert_number: input.vat_suspension_cert_number }
          : {}),
        ...(input.vat_suspension_po_ref !== undefined
          ? { vat_suspension_po_ref: input.vat_suspension_po_ref }
          : {}),
        ...(input.vat_suspension_valid_from !== undefined
          ? {
              vat_suspension_valid_from: input.vat_suspension_valid_from
                ? parseDateOnlyUtc(input.vat_suspension_valid_from)
                : null
            }
          : {}),
        ...(input.vat_suspension_valid_until !== undefined
          ? {
              vat_suspension_valid_until: input.vat_suspension_valid_until
                ? parseDateOnlyUtc(input.vat_suspension_valid_until)
                : null
            }
          : {}),
        updated_by: input.updated_by,
        version_lock: { increment: 1 }
      }
    });

    if (res.count === 0) return null;
    return this.findByIdAndTenant(tenantId, id);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: CustomerStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<CustomerRecord | null> {
    const res = await this.prisma.customer.updateMany({
      where: {
        id,
        tenant_id: tenantId,
        ...(expectedVersionLock !== undefined ? { version_lock: expectedVersionLock } : {})
      },
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      }
    });
    if (res.count === 0) return null;
    return this.findByIdAndTenant(tenantId, id);
  }
}
