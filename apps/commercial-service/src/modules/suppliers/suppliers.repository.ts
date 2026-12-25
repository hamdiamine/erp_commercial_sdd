import type {
  ActiveStatus,
  Prisma,
  PrismaClient,
  SupplierCategory,
  SupplierVatRegime
} from "../../generated/prisma/index.js";

export interface SupplierPaymentTermSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

export interface SupplierRecord {
  id: string;
  tenant_id: string;
  code: string;
  raison_sociale: string;
  matricule_fiscal: string | null;
  registre_rne: string | null;
  categorie_fournisseur: SupplierCategory;
  regime_tva: SupplierVatRegime;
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
  statut: ActiveStatus;
  version_lock: number;
  created_at: Date;
  updated_at: Date;
}

export interface CreateSupplierRepoInput {
  code: string;
  raison_sociale: string;
  matricule_fiscal: string | null;
  registre_rne: string | null;
  categorie_fournisseur: SupplierCategory;
  regime_tva: SupplierVatRegime;
  delai_paiement_jours: number;
  devise_defaut: string;
  modalite_paiement_id: string | null;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  ville: string | null;
  code_postal: string | null;
  pays: string | null;
  notes: string | null;
  contacts_json: unknown[];
  created_by: string;
}

export interface UpdateSupplierRepoInput {
  code?: string;
  raison_sociale?: string;
  matricule_fiscal?: string | null;
  registre_rne?: string | null;
  categorie_fournisseur?: SupplierCategory;
  regime_tva?: SupplierVatRegime;
  delai_paiement_jours?: number;
  devise_defaut?: string;
  modalite_paiement_id?: string | null;
  email?: string | null;
  telephone?: string | null;
  adresse?: string | null;
  ville?: string | null;
  code_postal?: string | null;
  pays?: string | null;
  notes?: string | null;
  contacts_json?: unknown[];
  updated_by: string;
  expected_version_lock?: number;
}

export interface ListSuppliersFilter {
  search?: string;
  categorie_fournisseur?: SupplierCategory;
  regime_tva?: SupplierVatRegime;
  statut?: ActiveStatus;
  page: number;
  limit: number;
}

export interface SuppliersRepository {
  findManyByTenant(
    tenantId: string,
    filter: ListSuppliersFilter
  ): Promise<{ items: SupplierRecord[]; total: number }>;
  findById(tenantId: string, id: string): Promise<SupplierRecord | null>;
  findByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<SupplierRecord | null>;
  findPaymentTermById(
    tenantId: string,
    id: string
  ): Promise<{ id: string; statut: ActiveStatus } | null>;
  create(tenantId: string, input: CreateSupplierRepoInput): Promise<SupplierRecord>;
  update(
    tenantId: string,
    id: string,
    input: UpdateSupplierRepoInput
  ): Promise<SupplierRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<SupplierRecord | null>;
}

const SUPPLIER_INCLUDE = {
  modalite_paiement: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true
    }
  }
} as const;

type PrismaSupplierRow = Prisma.SupplierGetPayload<{
  include: typeof SUPPLIER_INCLUDE;
}>;

function mapSupplier(row: PrismaSupplierRow): SupplierRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    code: row.code,
    raison_sociale: row.raison_sociale,
    matricule_fiscal: row.matricule_fiscal,
    registre_rne: row.registre_rne,
    categorie_fournisseur: row.categorie_fournisseur,
    regime_tva: row.regime_tva,
    delai_paiement_jours: row.delai_paiement_jours,
    devise_defaut: row.devise_defaut,
    modalite_paiement_id: row.modalite_paiement_id,
    modalite_paiement: row.modalite_paiement
      ? {
          id: row.modalite_paiement.id,
          code: row.modalite_paiement.code,
          libelle_fr: row.modalite_paiement.libelle_fr,
          libelle_ar: row.modalite_paiement.libelle_ar
        }
      : null,
    email: row.email,
    telephone: row.telephone,
    adresse: row.adresse,
    ville: row.ville,
    code_postal: row.code_postal,
    pays: row.pays,
    notes: row.notes,
    contacts_json: Array.isArray(row.contacts_json) ? row.contacts_json : [],
    statut: row.statut,
    version_lock: row.version_lock,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export class PrismaSuppliersRepository implements SuppliersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByTenant(
    tenantId: string,
    filter: ListSuppliersFilter
  ): Promise<{ items: SupplierRecord[]; total: number }> {
    const where: Prisma.SupplierWhereInput = {
      tenant_id: tenantId,
      ...(filter.categorie_fournisseur
        ? { categorie_fournisseur: filter.categorie_fournisseur }
        : {}),
      ...(filter.regime_tva ? { regime_tva: filter.regime_tva } : {}),
      ...(filter.statut ? { statut: filter.statut } : {})
    };

    if (filter.search) {
      where.OR = [
        { code: { contains: filter.search, mode: "insensitive" } },
        { raison_sociale: { contains: filter.search, mode: "insensitive" } },
        { matricule_fiscal: { contains: filter.search, mode: "insensitive" } },
        { email: { contains: filter.search, mode: "insensitive" } }
      ];
    }

    const skip = (filter.page - 1) * filter.limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.supplier.findMany({
        where,
        include: SUPPLIER_INCLUDE,
        orderBy: [{ raison_sociale: "asc" }, { code: "asc" }],
        skip,
        take: filter.limit
      }),
      this.prisma.supplier.count({ where })
    ]);

    return {
      items: rows.map(mapSupplier),
      total
    };
  }

  async findById(tenantId: string, id: string): Promise<SupplierRecord | null> {
    const row = await this.prisma.supplier.findFirst({
      where: { tenant_id: tenantId, id },
      include: SUPPLIER_INCLUDE
    });
    return row ? mapSupplier(row) : null;
  }

  async findByCode(
    tenantId: string,
    normalizedCode: string,
    excludeId?: string
  ): Promise<SupplierRecord | null> {
    const row = await this.prisma.supplier.findFirst({
      where: {
        tenant_id: tenantId,
        code: normalizedCode,
        ...(excludeId ? { id: { not: excludeId } } : {})
      },
      include: SUPPLIER_INCLUDE
    });
    return row ? mapSupplier(row) : null;
  }

  async findPaymentTermById(
    tenantId: string,
    id: string
  ): Promise<{ id: string; statut: ActiveStatus } | null> {
    return this.prisma.paymentTerm.findFirst({
      where: { tenant_id: tenantId, id },
      select: { id: true, statut: true }
    });
  }

  async create(tenantId: string, input: CreateSupplierRepoInput): Promise<SupplierRecord> {
    const row = await this.prisma.supplier.create({
      data: {
        tenant_id: tenantId,
        code: input.code,
        raison_sociale: input.raison_sociale,
        matricule_fiscal: input.matricule_fiscal,
        registre_rne: input.registre_rne,
        categorie_fournisseur: input.categorie_fournisseur,
        regime_tva: input.regime_tva,
        delai_paiement_jours: input.delai_paiement_jours,
        devise_defaut: input.devise_defaut,
        modalite_paiement_id: input.modalite_paiement_id,
        email: input.email,
        telephone: input.telephone,
        adresse: input.adresse,
        ville: input.ville,
        code_postal: input.code_postal,
        pays: input.pays,
        notes: input.notes,
        contacts_json: input.contacts_json as Prisma.InputJsonValue,
        statut: "ACTIF",
        created_by: input.created_by,
        updated_by: input.created_by
      },
      include: SUPPLIER_INCLUDE
    });
    return mapSupplier(row);
  }

  async update(
    tenantId: string,
    id: string,
    input: UpdateSupplierRepoInput
  ): Promise<SupplierRecord | null> {
    const data: Prisma.SupplierUncheckedUpdateManyInput = {
      updated_by: input.updated_by,
      version_lock: { increment: 1 }
    };

    if (input.code !== undefined) data.code = input.code;
    if (input.raison_sociale !== undefined) data.raison_sociale = input.raison_sociale;
    if (input.matricule_fiscal !== undefined) data.matricule_fiscal = input.matricule_fiscal;
    if (input.registre_rne !== undefined) data.registre_rne = input.registre_rne;
    if (input.categorie_fournisseur !== undefined) {
      data.categorie_fournisseur = input.categorie_fournisseur;
    }
    if (input.regime_tva !== undefined) data.regime_tva = input.regime_tva;
    if (input.delai_paiement_jours !== undefined) {
      data.delai_paiement_jours = input.delai_paiement_jours;
    }
    if (input.devise_defaut !== undefined) data.devise_defaut = input.devise_defaut;
    if (input.modalite_paiement_id !== undefined) {
      data.modalite_paiement_id = input.modalite_paiement_id;
    }
    if (input.email !== undefined) data.email = input.email;
    if (input.telephone !== undefined) data.telephone = input.telephone;
    if (input.adresse !== undefined) data.adresse = input.adresse;
    if (input.ville !== undefined) data.ville = input.ville;
    if (input.code_postal !== undefined) data.code_postal = input.code_postal;
    if (input.pays !== undefined) data.pays = input.pays;
    if (input.notes !== undefined) data.notes = input.notes;
    if (input.contacts_json !== undefined) {
      data.contacts_json = input.contacts_json as Prisma.InputJsonValue;
    }

    const updated = await this.prisma.supplier.updateMany({
      where: {
        tenant_id: tenantId,
        id,
        ...(input.expected_version_lock !== undefined
          ? { version_lock: input.expected_version_lock }
          : {})
      },
      data
    });

    if (updated.count === 0) return null;
    return this.findById(tenantId, id);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersionLock?: number
  ): Promise<SupplierRecord | null> {
    const updated = await this.prisma.supplier.updateMany({
      where: {
        tenant_id: tenantId,
        id,
        ...(expectedVersionLock !== undefined ? { version_lock: expectedVersionLock } : {})
      },
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      }
    });

    if (updated.count === 0) return null;
    return this.findById(tenantId, id);
  }
}
