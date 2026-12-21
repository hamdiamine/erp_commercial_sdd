import type {
  ActiveStatus,
  Prisma,
  PrismaClient,
  TreasuryAccountType,
  TreasuryMovementDirection,
  TreasuryMovementType
} from "../../generated/prisma/index.js";

export interface TreasuryAccountRecord {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_compte: TreasuryAccountType;
  devise: string;
  banque_nom: string | null;
  rib_iban: string | null;
  agence: string | null;
  solde_initial_tnd: string;
  solde_courant_tnd: string;
  gestion_session_requise: boolean;
  statut: ActiveStatus;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
}

export interface TreasuryMovementRecord {
  id: string;
  tenant_id: string;
  compte_tresorerie_id: string;
  session_caisse_id: string | null;
  reglement_id: string | null;
  bordereau_id: string | null;
  type_mouvement: TreasuryMovementType;
  sens: TreasuryMovementDirection;
  montant_tnd: string;
  solde_avant_tnd: string;
  solde_apres_tnd: string;
  date_mouvement: Date;
  reference_externe: string | null;
  motif: string | null;
  created_at: Date;
  created_by: string;
}

export interface ListTreasuryAccountsFilter {
  search?: string;
  type_compte?: TreasuryAccountType;
  statut?: ActiveStatus;
  gestion_session_requise?: boolean;
}

export interface ListTreasuryMovementsFilter {
  page: number;
  limit: number;
  date_debut?: string;
  date_fin?: string;
  type_mouvement?: TreasuryMovementType;
}

export interface CreateTreasuryAccountData {
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_compte: TreasuryAccountType;
  devise: string;
  banque_nom: string | null;
  rib_iban: string | null;
  agence: string | null;
  solde_initial_tnd: string;
  solde_courant_tnd: string;
  gestion_session_requise: boolean;
  created_by: string;
}

export interface UpdateTreasuryAccountData {
  code?: string;
  libelle_fr?: string;
  libelle_ar?: string | null;
  type_compte?: TreasuryAccountType;
  banque_nom?: string | null;
  rib_iban?: string | null;
  agence?: string | null;
  solde_initial_tnd?: string;
  solde_courant_tnd?: string;
  gestion_session_requise?: boolean;
  updated_by: string;
}

export interface TreasuryAccountsRepository {
  list(tenantId: string, filter: ListTreasuryAccountsFilter): Promise<TreasuryAccountRecord[]>;
  findById(tenantId: string, id: string): Promise<TreasuryAccountRecord | null>;
  findByCode(tenantId: string, code: string): Promise<TreasuryAccountRecord | null>;
  hasMovementsOrPayments(tenantId: string, accountId: string): Promise<boolean>;
  create(data: CreateTreasuryAccountData): Promise<TreasuryAccountRecord>;
  update(
    tenantId: string,
    id: string,
    data: UpdateTreasuryAccountData,
    expectedVersion?: number
  ): Promise<TreasuryAccountRecord | null>;
  updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersion?: number
  ): Promise<TreasuryAccountRecord | null>;
  listMovements(
    tenantId: string,
    accountId: string,
    filter: ListTreasuryMovementsFilter
  ): Promise<{ items: TreasuryMovementRecord[]; total: number }>;
}

function formatDecimal3(val: Prisma.Decimal | string | number): string {
  return Number(val.toString()).toFixed(3);
}

function mapAccount(row: {
  id: string;
  tenant_id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_compte: TreasuryAccountType;
  devise: string;
  banque_nom: string | null;
  rib_iban: string | null;
  agence: string | null;
  solde_initial_tnd: Prisma.Decimal;
  solde_courant_tnd: Prisma.Decimal;
  gestion_session_requise: boolean;
  statut: ActiveStatus;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
}): TreasuryAccountRecord {
  return {
    ...row,
    solde_initial_tnd: formatDecimal3(row.solde_initial_tnd),
    solde_courant_tnd: formatDecimal3(row.solde_courant_tnd)
  };
}

function mapMovement(row: {
  id: string;
  tenant_id: string;
  compte_tresorerie_id: string;
  session_caisse_id: string | null;
  reglement_id: string | null;
  bordereau_id: string | null;
  type_mouvement: TreasuryMovementType;
  sens: TreasuryMovementDirection;
  montant_tnd: Prisma.Decimal;
  solde_avant_tnd: Prisma.Decimal;
  solde_apres_tnd: Prisma.Decimal;
  date_mouvement: Date;
  reference_externe: string | null;
  motif: string | null;
  created_at: Date;
  created_by: string;
}): TreasuryMovementRecord {
  return {
    ...row,
    montant_tnd: formatDecimal3(row.montant_tnd),
    solde_avant_tnd: formatDecimal3(row.solde_avant_tnd),
    solde_apres_tnd: formatDecimal3(row.solde_apres_tnd)
  };
}

export class PrismaTreasuryAccountsRepository implements TreasuryAccountsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(
    tenantId: string,
    filter: ListTreasuryAccountsFilter
  ): Promise<TreasuryAccountRecord[]> {
    const where: Prisma.TreasuryAccountWhereInput = {
      tenant_id: tenantId
    };
    if (filter.type_compte) {
      where.type_compte = filter.type_compte;
    }
    if (filter.statut) {
      where.statut = filter.statut;
    }
    if (filter.gestion_session_requise !== undefined) {
      where.gestion_session_requise = filter.gestion_session_requise;
    }
    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      where.OR = [
        { code: { contains: q, mode: "insensitive" } },
        { libelle_fr: { contains: q, mode: "insensitive" } },
        { libelle_ar: { contains: q, mode: "insensitive" } },
        { banque_nom: { contains: q, mode: "insensitive" } },
        { rib_iban: { contains: q, mode: "insensitive" } }
      ];
    }

    const rows = await this.prisma.treasuryAccount.findMany({
      where,
      orderBy: [{ type_compte: "asc" }, { code: "asc" }]
    });
    return rows.map(mapAccount);
  }

  async findById(tenantId: string, id: string): Promise<TreasuryAccountRecord | null> {
    const row = await this.prisma.treasuryAccount.findFirst({
      where: { tenant_id: tenantId, id }
    });
    return row ? mapAccount(row) : null;
  }

  async findByCode(tenantId: string, code: string): Promise<TreasuryAccountRecord | null> {
    const row = await this.prisma.treasuryAccount.findFirst({
      where: { tenant_id: tenantId, code: { equals: code, mode: "insensitive" } }
    });
    return row ? mapAccount(row) : null;
  }

  async hasMovementsOrPayments(tenantId: string, accountId: string): Promise<boolean> {
    const [movCount, payCount] = await Promise.all([
      this.prisma.treasuryMovement.count({
        where: { tenant_id: tenantId, compte_tresorerie_id: accountId }
      }),
      this.prisma.customerPayment.count({
        where: { tenant_id: tenantId, compte_tresorerie_id: accountId }
      })
    ]);
    return movCount > 0 || payCount > 0;
  }

  async create(data: CreateTreasuryAccountData): Promise<TreasuryAccountRecord> {
    const row = await this.prisma.treasuryAccount.create({
      data: {
        tenant_id: data.tenant_id,
        code: data.code,
        libelle_fr: data.libelle_fr,
        libelle_ar: data.libelle_ar,
        type_compte: data.type_compte,
        devise: data.devise,
        banque_nom: data.banque_nom,
        rib_iban: data.rib_iban,
        agence: data.agence,
        solde_initial_tnd: data.solde_initial_tnd,
        solde_courant_tnd: data.solde_courant_tnd,
        gestion_session_requise: data.gestion_session_requise,
        statut: "ACTIF",
        created_by: data.created_by,
        updated_by: data.created_by
      }
    });
    return mapAccount(row);
  }

  async update(
    tenantId: string,
    id: string,
    data: UpdateTreasuryAccountData,
    expectedVersion?: number
  ): Promise<TreasuryAccountRecord | null> {
    const where: Prisma.TreasuryAccountWhereInput = {
      tenant_id: tenantId,
      id,
      ...(expectedVersion !== undefined ? { version_lock: expectedVersion } : {})
    };
    const result = await this.prisma.treasuryAccount.updateMany({
      where,
      data: {
        ...(data.code !== undefined ? { code: data.code } : {}),
        ...(data.libelle_fr !== undefined ? { libelle_fr: data.libelle_fr } : {}),
        ...(data.libelle_ar !== undefined ? { libelle_ar: data.libelle_ar } : {}),
        ...(data.type_compte !== undefined ? { type_compte: data.type_compte } : {}),
        ...(data.banque_nom !== undefined ? { banque_nom: data.banque_nom } : {}),
        ...(data.rib_iban !== undefined ? { rib_iban: data.rib_iban } : {}),
        ...(data.agence !== undefined ? { agence: data.agence } : {}),
        ...(data.solde_initial_tnd !== undefined
          ? { solde_initial_tnd: data.solde_initial_tnd }
          : {}),
        ...(data.solde_courant_tnd !== undefined
          ? { solde_courant_tnd: data.solde_courant_tnd }
          : {}),
        ...(data.gestion_session_requise !== undefined
          ? { gestion_session_requise: data.gestion_session_requise }
          : {}),
        updated_by: data.updated_by,
        version_lock: { increment: 1 }
      }
    });
    if (result.count === 0) return null;
    return this.findById(tenantId, id);
  }

  async updateStatus(
    tenantId: string,
    id: string,
    statut: ActiveStatus,
    updatedBy: string,
    expectedVersion?: number
  ): Promise<TreasuryAccountRecord | null> {
    const where: Prisma.TreasuryAccountWhereInput = {
      tenant_id: tenantId,
      id,
      ...(expectedVersion !== undefined ? { version_lock: expectedVersion } : {})
    };
    const result = await this.prisma.treasuryAccount.updateMany({
      where,
      data: {
        statut,
        updated_by: updatedBy,
        version_lock: { increment: 1 }
      }
    });
    if (result.count === 0) return null;
    return this.findById(tenantId, id);
  }

  async listMovements(
    tenantId: string,
    accountId: string,
    filter: ListTreasuryMovementsFilter
  ): Promise<{ items: TreasuryMovementRecord[]; total: number }> {
    const where: Prisma.TreasuryMovementWhereInput = {
      tenant_id: tenantId,
      compte_tresorerie_id: accountId
    };
    if (filter.type_mouvement) {
      where.type_mouvement = filter.type_mouvement;
    }
    if (filter.date_debut || filter.date_fin) {
      where.date_mouvement = {
        ...(filter.date_debut ? { gte: new Date(`${filter.date_debut}T00:00:00.000Z`) } : {}),
        ...(filter.date_fin ? { lte: new Date(`${filter.date_fin}T23:59:59.999Z`) } : {})
      };
    }

    const skip = (filter.page - 1) * filter.limit;
    const [rows, total] = await Promise.all([
      this.prisma.treasuryMovement.findMany({
        where,
        orderBy: [{ date_mouvement: "desc" }, { created_at: "desc" }],
        skip,
        take: filter.limit
      }),
      this.prisma.treasuryMovement.count({ where })
    ]);

    return {
      items: rows.map(mapMovement),
      total
    };
  }
}
