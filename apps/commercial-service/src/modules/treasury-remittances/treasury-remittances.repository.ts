import crypto from "node:crypto";
import { amountToWordsTnd } from "@repo/domain";
import type {
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PrismaClient,
  RemittanceLineStatus,
  RemittanceStatus,
  RemittanceType,
  UnpaidHandlingPolicy,
  WithholdingCertStatus
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  deduplicateDocumentLinks,
  formatIsoDateOnly,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import { AppError } from "../../lib/errors.js";
import { millimesBigIntToTnd, tndToMillimesBigInt } from "../payments/payments.repository.js";

export interface PortfolioKpis {
  en_portefeuille_count: number;
  en_portefeuille_tnd: string;
  echus_a_remettre_count: number;
  echus_a_remettre_tnd: string;
  remis_en_banque_count: number;
  remis_en_banque_tnd: string;
  impayes_ouverts_count: number;
  impayes_ouverts_tnd: string;
  encaisses_periode_count: number;
  encaisses_periode_tnd: string;
}

export interface PortfolioPaymentRecord {
  id: string;
  tenant_id: string;
  numero_reglement: string;
  exercice_comptable: number;
  client_id: string;
  client: {
    id: string;
    code_client: string;
    raison_sociale: string;
    matricule_fiscal: string;
  };
  date_reglement: Date;
  mode_reglement: PaymentMethod;
  compte_tresorerie_id: string | null;
  compte: {
    id: string;
    code: string;
    libelle_fr: string;
    banque_nom: string | null;
    rib_iban: string | null;
  } | null;
  montant_encaisse_tnd: string;
  montant_rs_tnd: string;
  montant_total_tnd: string;
  reference_piece: string | null;
  banque_emettrice: string | null;
  tireur: string | null;
  date_echeance_piece: Date | null;
  statut: PaymentStatus;
  date_encaissement: Date | null;
  politique_impaye_appliquee: UnpaidHandlingPolicy | null;
  reliquat_impaye_tnd: string;
  nb_rejets: number;
  motif_rejet: string | null;
  date_rejet: Date | null;
  frais_rejet_tnd: string;
  withholding_tax: {
    id: string;
    montant_rs_tnd: string;
    statut_certificat: WithholdingCertStatus;
  } | null;
  active_remittance: {
    bordereau_id: string;
    numero_bordereau: string;
    statut_bordereau: RemittanceStatus;
  } | null;
  version_lock: number;
}

export interface BankRemittanceLineRecord {
  id: string;
  bordereau_id: string;
  numero_bordereau: string;
  reglement_id: string;
  montant_tnd: string;
  est_representation: boolean;
  statut_ligne: RemittanceLineStatus;
  date_sort: Date | null;
  frais_bancaires_tnd: string;
  reglement: {
    id: string;
    numero_reglement: string;
    mode_reglement: PaymentMethod;
    reference_piece: string | null;
    banque_emettrice: string | null;
    tireur: string | null;
    date_echeance_piece: Date | null;
    statut: PaymentStatus;
    politique_impaye_appliquee: UnpaidHandlingPolicy | null;
    reliquat_impaye_tnd: string;
    nb_rejets: number;
    client: {
      id: string;
      code_client: string;
      raison_sociale: string;
    };
    withholding_tax: {
      id: string;
      montant_rs_tnd: string;
      statut_certificat: WithholdingCertStatus;
    } | null;
  };
}

export interface BankRemittanceRecord {
  id: string;
  tenant_id: string;
  numero_bordereau: string;
  exercice_comptable: number;
  compte_banque_id: string;
  compte_banque: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
    banque_nom: string | null;
    agence: string | null;
    rib_iban: string | null;
  };
  type_bordereau: RemittanceType;
  date_remise: Date;
  statut: RemittanceStatus;
  nb_pieces: number;
  montant_total_tnd: string;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  notes: string | null;
  submitted_at: Date | null;
  submitted_by: string | null;
  closed_at: Date | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  lignes: BankRemittanceLineRecord[];
  documentsLies?: LinkedDocumentsGroup;
}

export interface ListPortfolioFilter {
  page: number;
  limit: number;
  statut: "EN_PORTEFEUILLE" | "REMIS_EN_BANQUE" | "IMPAYE" | "REGULARISE" | "ENCAISSE" | "TOUS";
  mode_reglement?: "CHEQUE" | "EFFET_TRAITE";
  due_filter?: "ALL" | "DUE_TODAY" | "THIS_WEEK" | "OVERDUE";
  date_echeance_debut?: string;
  date_echeance_fin?: string;
  client_id?: string;
  banque_emettrice?: string;
  search?: string;
}

export interface ListRemittancesFilter {
  page: number;
  limit: number;
  statut?: RemittanceStatus;
  compte_banque_id?: string;
}

export interface CreateOrUpdateRemittanceParams {
  tenantId: string;
  userId: string;
  compteBanqueId: string;
  typeBordereau: RemittanceType;
  dateRemise: Date;
  notes: string | null;
  paymentIds: string[];
}

export interface SubmitRemittanceResult {
  remittance: BankRemittanceRecord;
  paymentIds: string[];
  representedPieces: Array<{
    payment_id: string;
    numero_reglement: string;
    customer_id: string;
    montant_encaisse_tnd: string;
    nb_rejets_precedents: number;
  }>;
}

export interface RevertRemittanceResult {
  remittance: BankRemittanceRecord;
  revertedPaymentIds: string[];
  revertedAt: string;
}

export interface BatchClearRemittanceResult {
  remittance: BankRemittanceRecord;
  clearedItems: Array<{
    payment_id: string;
    numero_reglement: string;
    customer_id: string;
    montant_encaisse_tnd: string;
    frais_bancaires_tnd: string;
    encours_libere_tnd: string;
    was_represented: boolean;
    reliquat_impaye_solde_tnd: string;
  }>;
  closedRemittance: {
    remittance_id: string;
    numero_bordereau: string;
    nb_cleared: number;
    nb_bounced: number;
    closed_at: string;
  } | null;
}

export interface TreasuryRemittancesRepository {
  listPortfolio(
    tenantId: string,
    filter: ListPortfolioFilter
  ): Promise<{ items: PortfolioPaymentRecord[]; total: number; kpis: PortfolioKpis }>;
  listRemittances(
    tenantId: string,
    filter: ListRemittancesFilter
  ): Promise<{ items: BankRemittanceRecord[]; total: number }>;
  findById(tenantId: string, id: string): Promise<BankRemittanceRecord | null>;
  createDraftAtomic(params: CreateOrUpdateRemittanceParams): Promise<BankRemittanceRecord>;
  updateDraftAtomic(
    remittanceId: string,
    params: CreateOrUpdateRemittanceParams
  ): Promise<BankRemittanceRecord>;
  deleteDraftAtomic(tenantId: string, remittanceId: string): Promise<void>;
  submitAtomic(tenantId: string, remittanceId: string, userId: string): Promise<SubmitRemittanceResult>;
  revertToDraftAtomic(
    tenantId: string,
    remittanceId: string,
    userId: string
  ): Promise<RevertRemittanceResult>;
  clearBatchAtomic(params: {
    tenantId: string;
    remittanceId: string;
    userId: string;
    dateEncaissement: Date;
    paymentIds?: string[];
    fraisBancairesMillimes: bigint;
  }): Promise<BatchClearRemittanceResult>;
}

const REMITTANCE_INCLUDE = {
  compte_banque: {
    select: {
      id: true,
      tenant_id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true,
      banque_nom: true,
      agence: true,
      rib_iban: true,
      statut: true
    }
  },
  lignes: {
    orderBy: { created_at: "asc" as const },
    include: {
      reglement: {
        select: {
          id: true,
          tenant_id: true,
          numero_reglement: true,
          date_reglement: true,
          mode_reglement: true,
          reference_piece: true,
          banque_emettrice: true,
          tireur: true,
          date_echeance_piece: true,
          statut: true,
          politique_impaye_appliquee: true,
          reliquat_impaye_tnd: true,
          nb_rejets: true,
          client: {
            select: {
              id: true,
              code_client: true,
              raison_sociale: true
            }
          },
          withholding_tax: {
            select: {
              id: true,
              montant_rs_tnd: true,
              statut_certificat: true
            }
          }
        }
      }
    }
  }
} as const;

type RawRemittanceWithInclude = Prisma.BankRemittanceGetPayload<{
  include: typeof REMITTANCE_INCLUDE;
}>;

function mapRemittance(row: RawRemittanceWithInclude): BankRemittanceRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_bordereau: row.numero_bordereau,
    exercice_comptable: row.exercice_comptable,
    compte_banque_id: row.compte_banque_id,
    compte_banque: row.compte_banque,
    type_bordereau: row.type_bordereau,
    date_remise: row.date_remise,
    statut: row.statut,
    nb_pieces: row.nb_pieces,
    montant_total_tnd: row.montant_total_tnd.toFixed(3),
    montant_lettres_fr: row.montant_lettres_fr,
    montant_lettres_ar: row.montant_lettres_ar,
    notes: row.notes,
    submitted_at: row.submitted_at,
    submitted_by: row.submitted_by,
    closed_at: row.closed_at,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    lignes: row.lignes.map((line) => ({
      id: line.id,
      bordereau_id: line.bordereau_id,
      numero_bordereau: row.numero_bordereau,
      reglement_id: line.reglement_id,
      montant_tnd: line.montant_tnd.toFixed(3),
      est_representation: line.est_representation,
      statut_ligne: line.statut_ligne,
      date_sort: line.date_sort,
      frais_bancaires_tnd: line.frais_bancaires_tnd.toFixed(3),
      reglement: {
        id: line.reglement.id,
        numero_reglement: line.reglement.numero_reglement,
        mode_reglement: line.reglement.mode_reglement,
        reference_piece: line.reglement.reference_piece,
        banque_emettrice: line.reglement.banque_emettrice,
        tireur: line.reglement.tireur,
        date_echeance_piece: line.reglement.date_echeance_piece,
        statut: line.reglement.statut,
        politique_impaye_appliquee: line.reglement.politique_impaye_appliquee,
        reliquat_impaye_tnd: line.reglement.reliquat_impaye_tnd.toFixed(3),
        nb_rejets: line.reglement.nb_rejets,
        client: line.reglement.client,
        withholding_tax: line.reglement.withholding_tax
          ? {
              id: line.reglement.withholding_tax.id,
              montant_rs_tnd: line.reglement.withholding_tax.montant_rs_tnd.toFixed(3),
              statut_certificat: line.reglement.withholding_tax.statut_certificat
            }
          : null
      }
    })),
    documentsLies: buildRemittanceLinkedDocuments(row)
  };
}

function buildRemittanceLinkedDocuments(row: RawRemittanceWithInclude): LinkedDocumentsGroup {
  const group = createEmptyLinkedDocuments();
  const tenantId = row.tenant_id;

  if (row.compte_banque && row.compte_banque.tenant_id === tenantId) {
    group.tiers.push({
      docType: "BANK_ACCOUNT",
      id: row.compte_banque.id,
      numero: `${row.compte_banque.code} — ${row.compte_banque.libelle_fr}`,
      statut: row.compte_banque.statut,
      extra: { codeTiers: row.compte_banque.code }
    });
  }

  for (const line of row.lignes) {
    if (line.tenant_id !== tenantId || line.reglement.tenant_id !== tenantId) continue;
    group.tresorerie.push({
      docType: "PAYMENT",
      id: line.reglement.id,
      numero: line.reglement.numero_reglement,
      date: formatIsoDateOnly(line.reglement.date_reglement),
      statut: line.reglement.statut,
      montantTnd: line.montant_tnd.toFixed(3),
      relationStatut: line.statut_ligne,
      extra: {
        modePaiement: line.reglement.mode_reglement,
        numeroPiece: line.reglement.reference_piece,
        estRepresentation: line.est_representation
      }
    });
  }

  group.tiers = deduplicateDocumentLinks(group.tiers);
  group.tresorerie = deduplicateDocumentLinks(group.tresorerie);
  return group;
}

function formatRemittanceNumber(year: number, seq: number): string {
  return `BOR-${String(year)}-${String(seq).padStart(5, "0")}`;
}

export class PrismaTreasuryRemittancesRepository implements TreasuryRemittancesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listPortfolio(
    tenantId: string,
    filter: ListPortfolioFilter
  ): Promise<{ items: PortfolioPaymentRecord[]; total: number; kpis: PortfolioKpis }> {
    const today = new Date();
    const todayStart = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    );
    const weekEnd = new Date(todayStart.getTime() + 7 * 86_400_000);
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

    const where: Prisma.CustomerPaymentWhereInput = {
      tenant_id: tenantId,
      mode_reglement: filter.mode_reglement ? filter.mode_reglement : { in: ["CHEQUE", "EFFET_TRAITE"] }
    };

    if (filter.statut === "TOUS") {
      where.statut = { notIn: ["BROUILLON", "ANNULE"] };
    } else {
      where.statut = filter.statut;
    }

    if (filter.client_id) where.client_id = filter.client_id;
    if (filter.banque_emettrice && filter.banque_emettrice.trim().length > 0) {
      where.banque_emettrice = { contains: filter.banque_emettrice.trim(), mode: "insensitive" };
    }

    const andConditions: Prisma.CustomerPaymentWhereInput[] = [];

    if (filter.date_echeance_debut || filter.date_echeance_fin) {
      andConditions.push({
        date_echeance_piece: {
          ...(filter.date_echeance_debut
            ? { gte: new Date(`${filter.date_echeance_debut}T00:00:00.000Z`) }
            : {}),
          ...(filter.date_echeance_fin
            ? { lte: new Date(`${filter.date_echeance_fin}T00:00:00.000Z`) }
            : {})
        }
      });
    }

    if (filter.due_filter === "DUE_TODAY") {
      andConditions.push({
        OR: [{ date_echeance_piece: { lte: todayStart } }, { date_echeance_piece: null }]
      });
    } else if (filter.due_filter === "OVERDUE") {
      andConditions.push({
        date_echeance_piece: { lt: todayStart }
      });
    } else if (filter.due_filter === "THIS_WEEK") {
      andConditions.push({
        date_echeance_piece: { gte: todayStart, lte: weekEnd }
      });
    }

    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      andConditions.push({
        OR: [
          { numero_reglement: { contains: q, mode: "insensitive" } },
          { reference_piece: { contains: q, mode: "insensitive" } },
          { banque_emettrice: { contains: q, mode: "insensitive" } },
          { client: { raison_sociale: { contains: q, mode: "insensitive" } } },
          { client: { code_client: { contains: q, mode: "insensitive" } } }
        ]
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const skip = (filter.page - 1) * filter.limit;

    const [rows, total, allPieces] = await Promise.all([
      this.prisma.customerPayment.findMany({
        where,
        include: {
          client: {
            select: {
              id: true,
              code_client: true,
              raison_sociale: true,
              matricule_fiscal: true
            }
          },
          compte: {
            select: {
              id: true,
              code: true,
              libelle_fr: true,
              banque_nom: true,
              rib_iban: true
            }
          },
          withholding_tax: {
            select: {
              id: true,
              montant_rs_tnd: true,
              statut_certificat: true
            }
          },
          remittance_lines: {
            where: { statut_ligne: "EN_ATTENTE" },
            include: {
              bordereau: {
                select: {
                  id: true,
                  numero_bordereau: true,
                  statut: true
                }
              }
            }
          }
        },
        orderBy: [{ date_echeance_piece: "asc" }, { date_reglement: "desc" }],
        skip,
        take: filter.limit
      }),
      this.prisma.customerPayment.count({ where }),
      this.prisma.customerPayment.findMany({
        where: {
          tenant_id: tenantId,
          mode_reglement: { in: ["CHEQUE", "EFFET_TRAITE"] },
          statut: { notIn: ["BROUILLON", "ANNULE"] }
        },
        select: {
          statut: true,
          mode_reglement: true,
          montant_encaisse_tnd: true,
          reliquat_impaye_tnd: true,
          date_echeance_piece: true,
          date_encaissement: true
        }
      })
    ]);

    let enPortefeuilleCount = 0;
    let enPortefeuilleTnd = 0n;
    let echusCount = 0;
    let echusTnd = 0n;
    let remisCount = 0;
    let remisTnd = 0n;
    let impayesCount = 0;
    let impayesTnd = 0n;
    let encaissesCount = 0;
    let encaissesTnd = 0n;

    for (const p of allPieces) {
      const enc = tndToMillimesBigInt(p.montant_encaisse_tnd);
      const relImp = tndToMillimesBigInt(p.reliquat_impaye_tnd);

      if (p.statut === "EN_PORTEFEUILLE") {
        enPortefeuilleCount += 1;
        enPortefeuilleTnd += enc;
        const isDue =
          p.date_echeance_piece === null
            ? p.mode_reglement === "CHEQUE"
            : p.date_echeance_piece <= todayStart;
        if (isDue) {
          echusCount += 1;
          echusTnd += enc;
        }
      } else if (p.statut === "REMIS_EN_BANQUE") {
        remisCount += 1;
        remisTnd += enc;
      } else if (p.statut === "IMPAYE" && relImp > 0n) {
        impayesCount += 1;
        impayesTnd += relImp;
      } else if (p.statut === "ENCAISSE" && p.date_encaissement && p.date_encaissement >= monthStart) {
        encaissesCount += 1;
        encaissesTnd += enc;
      }
    }

    const items: PortfolioPaymentRecord[] = rows.map((r) => {
      const activeLine = r.remittance_lines[0] ?? null;
      return {
        id: r.id,
        tenant_id: r.tenant_id,
        numero_reglement: r.numero_reglement,
        exercice_comptable: r.exercice_comptable,
        client_id: r.client_id,
        client: r.client,
        date_reglement: r.date_reglement,
        mode_reglement: r.mode_reglement,
        compte_tresorerie_id: r.compte_tresorerie_id,
        compte: r.compte,
        montant_encaisse_tnd: r.montant_encaisse_tnd.toFixed(3),
        montant_rs_tnd: r.montant_rs_tnd.toFixed(3),
        montant_total_tnd: r.montant_total_tnd.toFixed(3),
        reference_piece: r.reference_piece,
        banque_emettrice: r.banque_emettrice,
        tireur: r.tireur,
        date_echeance_piece: r.date_echeance_piece,
        statut: r.statut,
        date_encaissement: r.date_encaissement,
        politique_impaye_appliquee: r.politique_impaye_appliquee,
        reliquat_impaye_tnd: r.reliquat_impaye_tnd.toFixed(3),
        nb_rejets: r.nb_rejets,
        motif_rejet: r.motif_rejet,
        date_rejet: r.date_rejet,
        frais_rejet_tnd: r.frais_rejet_tnd.toFixed(3),
        withholding_tax: r.withholding_tax
          ? {
              id: r.withholding_tax.id,
              montant_rs_tnd: r.withholding_tax.montant_rs_tnd.toFixed(3),
              statut_certificat: r.withholding_tax.statut_certificat
            }
          : null,
        active_remittance: activeLine
          ? {
              bordereau_id: activeLine.bordereau.id,
              numero_bordereau: activeLine.bordereau.numero_bordereau,
              statut_bordereau: activeLine.bordereau.statut
            }
          : null,
        version_lock: r.version_lock
      };
    });

    return {
      items,
      total,
      kpis: {
        en_portefeuille_count: enPortefeuilleCount,
        en_portefeuille_tnd: millimesBigIntToTnd(enPortefeuilleTnd),
        echus_a_remettre_count: echusCount,
        echus_a_remettre_tnd: millimesBigIntToTnd(echusTnd),
        remis_en_banque_count: remisCount,
        remis_en_banque_tnd: millimesBigIntToTnd(remisTnd),
        impayes_ouverts_count: impayesCount,
        impayes_ouverts_tnd: millimesBigIntToTnd(impayesTnd),
        encaisses_periode_count: encaissesCount,
        encaisses_periode_tnd: millimesBigIntToTnd(encaissesTnd)
      }
    };
  }

  async listRemittances(
    tenantId: string,
    filter: ListRemittancesFilter
  ): Promise<{ items: BankRemittanceRecord[]; total: number }> {
    const where: Prisma.BankRemittanceWhereInput = { tenant_id: tenantId };
    if (filter.statut) where.statut = filter.statut;
    if (filter.compte_banque_id) where.compte_banque_id = filter.compte_banque_id;

    const skip = (filter.page - 1) * filter.limit;
    const [rows, total] = await Promise.all([
      this.prisma.bankRemittance.findMany({
        where,
        include: REMITTANCE_INCLUDE,
        orderBy: [{ date_remise: "desc" }, { created_at: "desc" }],
        skip,
        take: filter.limit
      }),
      this.prisma.bankRemittance.count({ where })
    ]);

    return {
      items: rows.map(mapRemittance),
      total
    };
  }

  async findById(tenantId: string, id: string): Promise<BankRemittanceRecord | null> {
    const row = await this.prisma.bankRemittance.findFirst({
      where: { tenant_id: tenantId, id },
      include: REMITTANCE_INCLUDE
    });
    return row ? mapRemittance(row) : null;
  }

  private async validateBankAndPiecesInTx(
    tx: Prisma.TransactionClient,
    params: CreateOrUpdateRemittanceParams,
    excludeRemittanceId?: string
  ): Promise<{
    pieces: Array<{
      id: string;
      montant_encaisse_millimes: bigint;
      est_representation: boolean;
    }>;
    totalMillimes: bigint;
  }> {
    const account = await tx.treasuryAccount.findFirst({
      where: { tenant_id: params.tenantId, id: params.compteBanqueId }
    });
    if (!account) {
      throw new AppError(404, "NOT_FOUND", "Compte bancaire introuvable");
    }
    if (account.statut !== "ACTIF" || account.type_compte !== "BANQUE") {
      throw new AppError(
        400,
        "ERR-PAY-ACCOUNT-TYPE-MISMATCH",
        "Le compte destinataire du bordereau doit être un compte BANQUE actif"
      );
    }

    const uniqueIds = Array.from(new Set(params.paymentIds)).sort();
    if (uniqueIds.length === 0) {
      throw new AppError(400, "ERR-REM-EMPTY", "Un bordereau doit contenir au moins une pièce");
    }

    const payments = await tx.customerPayment.findMany({
      where: {
        tenant_id: params.tenantId,
        id: { in: uniqueIds }
      },
      include: {
        remittance_lines: {
          where: {
            statut_ligne: "EN_ATTENTE",
            ...(excludeRemittanceId ? { bordereau_id: { not: excludeRemittanceId } } : {})
          }
        }
      }
    });

    if (payments.length !== uniqueIds.length) {
      throw new AppError(404, "NOT_FOUND", "Une ou plusieurs pièces sélectionnées sont introuvables");
    }

    let totalMillimes = 0n;
    const validated: Array<{
      id: string;
      montant_encaisse_millimes: bigint;
      est_representation: boolean;
    }> = [];

    for (const p of payments) {
      // Homogeneity & Escompte checks
      if (params.typeBordereau === "EFFET_ESCOMPTE" && p.mode_reglement === "CHEQUE") {
        throw new AppError(
          400,
          "ERR-REM-ESCOMPTE-TRAITE-ONLY",
          "L'escompte bancaire est strictement réservé aux traites (EFFET_TRAITE)"
        );
      }
      if (params.typeBordereau === "CHEQUE" && p.mode_reglement !== "CHEQUE") {
        throw new AppError(
          400,
          "ERR-REM-TYPE-MISMATCH",
          "Un bordereau de chèques ne peut contenir que des règlements de type CHEQUE"
        );
      }
      if (
        (params.typeBordereau === "EFFET_ENCAISSEMENT" ||
          params.typeBordereau === "EFFET_ESCOMPTE") &&
        p.mode_reglement !== "EFFET_TRAITE"
      ) {
        throw new AppError(
          400,
          "ERR-REM-TYPE-MISMATCH",
          "Un bordereau d'effets ne peut contenir que des règlements de type EFFET_TRAITE"
        );
      }

      if (p.remittance_lines.length > 0) {
        throw new AppError(
          409,
          "ERR-REM-PAYMENT-NOT-IN-PORTFOLIO",
          `La pièce ${p.numero_reglement} est déjà rattachée à un autre bordereau actif`
        );
      }

      const montantEnc = tndToMillimesBigInt(p.montant_encaisse_tnd);
      let estRepresentation = false;

      if (p.statut === "EN_PORTEFEUILLE") {
        estRepresentation = false;
      } else if (p.statut === "IMPAYE") {
        const relImp = tndToMillimesBigInt(p.reliquat_impaye_tnd);
        if (p.politique_impaye_appliquee !== "SUIVI_PIECE" || relImp !== montantEnc) {
          throw new AppError(
            409,
            "ERR-PAY-REPRESENTATION-NOT-ELIGIBLE",
            `La pièce impayée ${p.numero_reglement} n'est pas éligible à la représentation en banque`
          );
        }
        estRepresentation = true;
      } else {
        throw new AppError(
          409,
          "ERR-REM-PAYMENT-NOT-IN-PORTFOLIO",
          `La pièce ${p.numero_reglement} n'est ni en portefeuille ni impayée représentable`
        );
      }

      totalMillimes += montantEnc;
      validated.push({
        id: p.id,
        montant_encaisse_millimes: montantEnc,
        est_representation: estRepresentation
      });
    }

    return { pieces: validated, totalMillimes };
  }

  async createDraftAtomic(params: CreateOrUpdateRemittanceParams): Promise<BankRemittanceRecord> {
    return this.prisma.$transaction(async (tx) => {
      const { pieces, totalMillimes } = await this.validateBankAndPiecesInTx(tx, params);
      const draftNumber = `BROUILLON-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

      const created = await tx.bankRemittance.create({
        data: {
          tenant_id: params.tenantId,
          numero_bordereau: draftNumber,
          exercice_comptable: params.dateRemise.getUTCFullYear(),
          compte_banque_id: params.compteBanqueId,
          type_bordereau: params.typeBordereau,
          date_remise: params.dateRemise,
          statut: "BROUILLON",
          nb_pieces: pieces.length,
          montant_total_tnd: millimesBigIntToTnd(totalMillimes),
          notes: params.notes,
          created_by: params.userId,
          updated_by: params.userId,
          lignes: {
            create: pieces.map((p) => ({
              tenant_id: params.tenantId,
              reglement_id: p.id,
              montant_tnd: millimesBigIntToTnd(p.montant_encaisse_millimes),
              est_representation: p.est_representation,
              statut_ligne: "EN_ATTENTE"
            }))
          }
        },
        include: REMITTANCE_INCLUDE
      });

      return mapRemittance(created);
    });
  }

  async updateDraftAtomic(
    remittanceId: string,
    params: CreateOrUpdateRemittanceParams
  ): Promise<BankRemittanceRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "tres_bordereau_remise"
        WHERE "id" = ${remittanceId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;

      const existing = await tx.bankRemittance.findFirst({
        where: { tenant_id: params.tenantId, id: remittanceId }
      });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Bordereau de remise introuvable");
      }
      if (existing.statut !== "BROUILLON") {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Seul un bordereau au statut BROUILLON peut être modifié"
        );
      }

      const { pieces, totalMillimes } = await this.validateBankAndPiecesInTx(
        tx,
        params,
        existing.id
      );

      await tx.bankRemittanceLine.deleteMany({
        where: { tenant_id: params.tenantId, bordereau_id: existing.id }
      });

      const updated = await tx.bankRemittance.update({
        where: { id: existing.id },
        data: {
          exercice_comptable: params.dateRemise.getUTCFullYear(),
          compte_banque_id: params.compteBanqueId,
          type_bordereau: params.typeBordereau,
          date_remise: params.dateRemise,
          nb_pieces: pieces.length,
          montant_total_tnd: millimesBigIntToTnd(totalMillimes),
          notes: params.notes,
          updated_by: params.userId,
          version_lock: { increment: 1 },
          lignes: {
            create: pieces.map((p) => ({
              tenant_id: params.tenantId,
              reglement_id: p.id,
              montant_tnd: millimesBigIntToTnd(p.montant_encaisse_millimes),
              est_representation: p.est_representation,
              statut_ligne: "EN_ATTENTE"
            }))
          }
        },
        include: REMITTANCE_INCLUDE
      });

      return mapRemittance(updated);
    });
  }

  async deleteDraftAtomic(tenantId: string, remittanceId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.bankRemittance.findFirst({
        where: { tenant_id: tenantId, id: remittanceId }
      });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Bordereau de remise introuvable");
      }
      if (existing.statut !== "BROUILLON") {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Seul un bordereau au statut BROUILLON peut être supprimé"
        );
      }
      await tx.bankRemittance.delete({ where: { id: existing.id } });
    });
  }

  async submitAtomic(
    tenantId: string,
    remittanceId: string,
    userId: string
  ): Promise<SubmitRemittanceResult> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "tres_bordereau_remise"
        WHERE "id" = ${remittanceId}::uuid AND "tenant_id" = ${tenantId}::uuid
        FOR UPDATE
      `;

      const existing = await tx.bankRemittance.findFirst({
        where: { tenant_id: tenantId, id: remittanceId },
        include: { lignes: true }
      });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Bordereau de remise introuvable");
      }
      if (existing.statut !== "BROUILLON") {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Ce bordereau a déjà été remis en banque"
        );
      }
      if (existing.lignes.length === 0) {
        throw new AppError(400, "ERR-REM-EMPTY", "Impossible de valider un bordereau vide");
      }

      const paymentIds = existing.lignes.map((l) => l.reglement_id).sort();
      for (const pid of paymentIds) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "com_reglement"
          WHERE "id" = ${pid}::uuid AND "tenant_id" = ${tenantId}::uuid
          FOR UPDATE
        `;
      }

      const payments = await tx.customerPayment.findMany({
        where: { tenant_id: tenantId, id: { in: paymentIds } }
      });
      const paymentMap = new Map(payments.map((p) => [p.id, p]));

      let totalMillimes = 0n;
      const representedPieces: SubmitRemittanceResult["representedPieces"] = [];

      for (const line of existing.lignes) {
        const p = paymentMap.get(line.reglement_id);
        if (!p) {
          throw new AppError(404, "NOT_FOUND", "Pièce introuvable");
        }
        const montantEnc = tndToMillimesBigInt(p.montant_encaisse_tnd);
        if (p.statut === "EN_PORTEFEUILLE") {
          // OK
        } else if (
          p.statut === "IMPAYE" &&
          p.politique_impaye_appliquee === "SUIVI_PIECE" &&
          tndToMillimesBigInt(p.reliquat_impaye_tnd) === montantEnc
        ) {
          representedPieces.push({
            payment_id: p.id,
            numero_reglement: p.numero_reglement,
            customer_id: p.client_id,
            montant_encaisse_tnd: p.montant_encaisse_tnd.toFixed(3),
            nb_rejets_precedents: Math.max(1, p.nb_rejets)
          });
        } else {
          throw new AppError(
            409,
            "ERR-REM-PAYMENT-NOT-IN-PORTFOLIO",
            `La pièce ${p.numero_reglement} n'est plus éligible à la remise en banque`
          );
        }
        totalMillimes += montantEnc;
      }

      // Assign gapless BOR-YYYY-NNNNN if still a draft number
      let numeroBordereau = existing.numero_bordereau;
      if (!numeroBordereau.startsWith("BOR-")) {
        const year = existing.date_remise.getUTCFullYear();
        const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
          INSERT INTO "com_sequence_document" ("id", "tenant_id", "document_type", "exercice", "dernier_numero", "updated_at")
          VALUES (${crypto.randomUUID()}::uuid, ${tenantId}::uuid, 'REMITTANCE'::"SalesDocumentType", ${year}, 1, NOW())
          ON CONFLICT ("tenant_id", "document_type", "exercice")
          DO UPDATE SET
            "dernier_numero" = "com_sequence_document"."dernier_numero" + 1,
            "updated_at" = NOW()
          RETURNING "dernier_numero"
        `;
        const nextSeq = seqRows[0]?.dernier_numero ?? 1;
        numeroBordereau = formatRemittanceNumber(year, nextSeq);
      }

      // Transition all payments to REMIS_EN_BANQUE
      await tx.customerPayment.updateMany({
        where: { tenant_id: tenantId, id: { in: paymentIds } },
        data: {
          statut: "REMIS_EN_BANQUE",
          compte_tresorerie_id: existing.compte_banque_id,
          updated_by: userId
        }
      });

      const montantLettresFr = amountToWordsTnd(Number(totalMillimes), "fr");
      const montantLettresAr = amountToWordsTnd(Number(totalMillimes), "ar");

      const submitted = await tx.bankRemittance.update({
        where: { id: existing.id },
        data: {
          numero_bordereau: numeroBordereau,
          statut: "REMIS",
          nb_pieces: existing.lignes.length,
          montant_total_tnd: millimesBigIntToTnd(totalMillimes),
          montant_lettres_fr: montantLettresFr,
          montant_lettres_ar: montantLettresAr,
          submitted_at: new Date(),
          submitted_by: userId,
          updated_by: userId,
          version_lock: { increment: 1 }
        },
        include: REMITTANCE_INCLUDE
      });

      return {
        remittance: mapRemittance(submitted),
        paymentIds,
        representedPieces
      };
    });
  }

  async revertToDraftAtomic(
    tenantId: string,
    remittanceId: string,
    userId: string
  ): Promise<RevertRemittanceResult> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "tres_bordereau_remise"
        WHERE "id" = ${remittanceId}::uuid AND "tenant_id" = ${tenantId}::uuid
        FOR UPDATE
      `;

      const existing = await tx.bankRemittance.findFirst({
        where: { tenant_id: tenantId, id: remittanceId },
        include: { lignes: true }
      });
      if (!existing) {
        throw new AppError(404, "NOT_FOUND", "Bordereau de remise introuvable");
      }
      if (existing.statut !== "REMIS") {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Seul un bordereau au statut REMIS peut être retourné en brouillon"
        );
      }

      const hasOutcome = existing.lignes.some((l) => l.statut_ligne !== "EN_ATTENTE");
      if (hasOutcome) {
        throw new AppError(
          409,
          "ERR-REM-CANNOT-REVERT-HAS-OUTCOME",
          "Impossible de retourner ce bordereau en brouillon : au moins une pièce a déjà reçu un sort bancaire"
        );
      }

      const revertedPaymentIds: string[] = [];
      for (const line of existing.lignes) {
        revertedPaymentIds.push(line.reglement_id);
        await tx.customerPayment.update({
          where: { id: line.reglement_id },
          data: {
            statut: line.est_representation ? "IMPAYE" : "EN_PORTEFEUILLE",
            ...(line.est_representation ? {} : { compte_tresorerie_id: null }),
            updated_by: userId,
            version_lock: { increment: 1 }
          }
        });
      }

      const revertedAt = new Date();
      const updated = await tx.bankRemittance.update({
        where: { id: existing.id },
        data: {
          statut: "BROUILLON",
          submitted_at: null,
          submitted_by: null,
          updated_by: userId,
          version_lock: { increment: 1 }
        },
        include: REMITTANCE_INCLUDE
      });

      return {
        remittance: mapRemittance(updated),
        revertedPaymentIds,
        revertedAt: revertedAt.toISOString()
      };
    });
  }

  async clearBatchAtomic(params: {
    tenantId: string;
    remittanceId: string;
    userId: string;
    dateEncaissement: Date;
    paymentIds?: string[];
    fraisBancairesMillimes: bigint;
  }): Promise<BatchClearRemittanceResult> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "tres_bordereau_remise"
        WHERE "id" = ${params.remittanceId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;

      const remittance = await tx.bankRemittance.findFirst({
        where: { tenant_id: params.tenantId, id: params.remittanceId },
        include: { lignes: true }
      });
      if (!remittance) {
        throw new AppError(404, "NOT_FOUND", "Bordereau de remise introuvable");
      }
      if (remittance.statut !== "REMIS") {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "L'encaissement groupé n'est autorisé que sur un bordereau au statut REMIS"
        );
      }

      const pendingLines = remittance.lignes.filter((l) => l.statut_ligne === "EN_ATTENTE");
      const targetLines = params.paymentIds
        ? pendingLines.filter((l) => params.paymentIds!.includes(l.reglement_id))
        : pendingLines;

      if (targetLines.length === 0) {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Aucune pièce en attente éligible à l'encaissement dans ce bordereau"
        );
      }
      if (params.paymentIds && targetLines.length !== new Set(params.paymentIds).size) {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Certaines pièces demandées ne sont pas en attente dans ce bordereau"
        );
      }

      // Lock bank account
      const lockedAcc = await tx.$queryRaw<Array<{ solde_courant_tnd: string }>>`
        SELECT "solde_courant_tnd"::text
        FROM "ref_compte_tresorerie"
        WHERE "id" = ${remittance.compte_banque_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
      let bankBalance = tndToMillimesBigInt(lockedAcc[0]?.solde_courant_tnd ?? "0.000");

      const clearedItems: BatchClearRemittanceResult["clearedItems"] = [];
      const sortedLines = [...targetLines].sort((a, b) =>
        a.reglement_id.localeCompare(b.reglement_id)
      );

      for (let idx = 0; idx < sortedLines.length; idx++) {
        const line = sortedLines[idx]!;
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "com_reglement"
          WHERE "id" = ${line.reglement_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
          FOR UPDATE
        `;
        const payment = await tx.customerPayment.findFirst({
          where: { tenant_id: params.tenantId, id: line.reglement_id }
        });
        if (!payment || payment.statut !== "REMIS_EN_BANQUE") {
          throw new AppError(
            409,
            "ERR-PAY-INVALID-TRANSITION",
            "Une pièce du bordereau n'est plus au statut REMIS_EN_BANQUE"
          );
        }

        const montantEnc = tndToMillimesBigInt(payment.montant_encaisse_tnd);
        const montantTotal = tndToMillimesBigInt(payment.montant_total_tnd);
        const reliquatImpayeBefore = tndToMillimesBigInt(payment.reliquat_impaye_tnd);
        const encoursLibereBefore = tndToMillimesBigInt(payment.encours_libere_tnd);
        const wasRepresented = line.est_representation || reliquatImpayeBefore > 0n;

        const soldeAvant = bankBalance;
        bankBalance += montantEnc;

        await tx.treasuryMovement.create({
          data: {
            tenant_id: params.tenantId,
            compte_tresorerie_id: remittance.compte_banque_id,
            reglement_id: payment.id,
            bordereau_id: remittance.id,
            type_mouvement: "REMISE_BANQUE",
            sens: "ENTREE",
            montant_tnd: millimesBigIntToTnd(montantEnc),
            solde_avant_tnd: millimesBigIntToTnd(soldeAvant),
            solde_apres_tnd: millimesBigIntToTnd(bankBalance),
            date_mouvement: params.dateEncaissement,
            reference_externe: remittance.numero_bordereau,
            motif: `Encaissement bordereau ${remittance.numero_bordereau} (${payment.numero_reglement})`,
            created_by: params.userId
          }
        });

        let encoursDelta = 0n;
        let nextEncoursLibere = encoursLibereBefore;
        if (wasRepresented && reliquatImpayeBefore > 0n) {
          encoursDelta = montantEnc;
          nextEncoursLibere = encoursLibereBefore + montantEnc;
        } else if (encoursLibereBefore === 0n) {
          encoursDelta = montantTotal;
          nextEncoursLibere = montantTotal;
        }

        if (encoursDelta > 0n) {
          const lockedClients = await tx.$queryRaw<Array<{ encours_consomme_tnd: string }>>`
            SELECT "encours_consomme_tnd"::text
            FROM "ref_client"
            WHERE "id" = ${payment.client_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
            FOR UPDATE
          `;
          const curEnc = tndToMillimesBigInt(lockedClients[0]?.encours_consomme_tnd ?? "0.000");
          const nextEnc = curEnc > encoursDelta ? curEnc - encoursDelta : 0n;
          await tx.customer.update({
            where: { id: payment.client_id },
            data: {
              encours_consomme_tnd: millimesBigIntToTnd(nextEnc),
              updated_by: params.userId,
              version_lock: { increment: 1 }
            }
          });
        }

        await tx.customerPayment.update({
          where: { id: payment.id },
          data: {
            statut: "ENCAISSE",
            date_encaissement: params.dateEncaissement,
            reliquat_impaye_tnd: "0.000",
            encours_libere_tnd: millimesBigIntToTnd(nextEncoursLibere),
            updated_by: params.userId,
            version_lock: { increment: 1 }
          }
        });

        const lineFees = idx === 0 ? params.fraisBancairesMillimes : 0n;
        await tx.bankRemittanceLine.update({
          where: { id: line.id },
          data: {
            statut_ligne: "ENCAISSE",
            date_sort: params.dateEncaissement,
            frais_bancaires_tnd: millimesBigIntToTnd(lineFees)
          }
        });

        clearedItems.push({
          payment_id: payment.id,
          numero_reglement: payment.numero_reglement,
          customer_id: payment.client_id,
          montant_encaisse_tnd: millimesBigIntToTnd(montantEnc),
          frais_bancaires_tnd: millimesBigIntToTnd(lineFees),
          encours_libere_tnd: millimesBigIntToTnd(encoursDelta),
          was_represented: wasRepresented,
          reliquat_impaye_solde_tnd: millimesBigIntToTnd(reliquatImpayeBefore)
        });
      }

      if (params.fraisBancairesMillimes > 0n) {
        const soldeAvantFees = bankBalance;
        bankBalance -= params.fraisBancairesMillimes;
        await tx.treasuryMovement.create({
          data: {
            tenant_id: params.tenantId,
            compte_tresorerie_id: remittance.compte_banque_id,
            bordereau_id: remittance.id,
            type_mouvement: "FRAIS_BANCAIRES",
            sens: "SORTIE",
            montant_tnd: millimesBigIntToTnd(params.fraisBancairesMillimes),
            solde_avant_tnd: millimesBigIntToTnd(soldeAvantFees),
            solde_apres_tnd: millimesBigIntToTnd(bankBalance),
            date_mouvement: params.dateEncaissement,
            reference_externe: remittance.numero_bordereau,
            motif: `Frais bancaires bordereau ${remittance.numero_bordereau}`,
            created_by: params.userId
          }
        });
      }

      await tx.treasuryAccount.update({
        where: { id: remittance.compte_banque_id },
        data: {
          solde_courant_tnd: millimesBigIntToTnd(bankBalance),
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });

      // Check auto-close
      const remainingPending = await tx.bankRemittanceLine.count({
        where: {
          tenant_id: params.tenantId,
          bordereau_id: remittance.id,
          statut_ligne: "EN_ATTENTE"
        }
      });

      let closedRemittance: BatchClearRemittanceResult["closedRemittance"] = null;
      if (remainingPending === 0) {
        const allLines = await tx.bankRemittanceLine.findMany({
          where: { tenant_id: params.tenantId, bordereau_id: remittance.id }
        });
        const nbCleared = allLines.filter((l) => l.statut_ligne === "ENCAISSE").length;
        const nbBounced = allLines.filter((l) => l.statut_ligne === "IMPAYE").length;
        const closedAt = new Date();
        await tx.bankRemittance.update({
          where: { id: remittance.id },
          data: {
            statut: "CLOTURE",
            closed_at: closedAt,
            updated_by: params.userId,
            version_lock: { increment: 1 }
          }
        });
        closedRemittance = {
          remittance_id: remittance.id,
          numero_bordereau: remittance.numero_bordereau,
          nb_cleared: nbCleared,
          nb_bounced: nbBounced,
          closed_at: closedAt.toISOString()
        };
      }

      const full = await tx.bankRemittance.findUniqueOrThrow({
        where: { id: remittance.id },
        include: REMITTANCE_INCLUDE
      });

      return {
        remittance: mapRemittance(full),
        clearedItems,
        closedRemittance
      };
    });
  }
}
