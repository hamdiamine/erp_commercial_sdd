import crypto from "node:crypto";
import type {
  AllocationStatus,
  InvoiceStatus,
  PaymentMethod,
  PaymentScheduleStatus,
  PaymentSettlementStatus,
  PaymentStatus,
  Prisma,
  PrismaClient,
  TreasuryAccountType,
  WithholdingCertStatus,
  WithholdingTaxBase
} from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";

export function tndToMillimesBigInt(value: string | Prisma.Decimal): bigint {
  const raw = typeof value === "string" ? value : value.toFixed(3);
  const trimmed = raw.trim();
  const neg = trimmed.startsWith("-");
  const clean = neg ? trimmed.slice(1) : trimmed;
  const [intPart = "0", fracPart = "000"] = clean.split(".");
  const padded = fracPart.padEnd(3, "0").slice(0, 3);
  const res = BigInt(intPart) * 1000n + BigInt(padded);
  return neg ? -res : res;
}

export function millimesBigIntToTnd(millimes: bigint): string {
  const neg = millimes < 0n;
  const abs = neg ? -millimes : millimes;
  const intPart = abs / 1000n;
  const fracPart = (abs % 1000n).toString().padStart(3, "0");
  return `${neg ? "-" : ""}${intPart.toString()}.${fracPart}`;
}

export function percentStringToBpsBigInt(value: string | Prisma.Decimal): bigint {
  const raw = typeof value === "string" ? value : value.toFixed(2);
  const trimmed = raw.trim();
  const [intPart = "0", fracPart = "00"] = trimmed.split(".");
  const padded = fracPart.padEnd(2, "0").slice(0, 2);
  return BigInt(intPart) * 100n + BigInt(padded);
}

export interface PaymentCustomerSummary {
  id: string;
  code_client: string;
  raison_sociale: string;
  matricule_fiscal: string;
  encours_autorise_tnd: string;
  encours_consomme_tnd: string;
}

export interface PaymentAccountSummary {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  type_compte: TreasuryAccountType;
  gestion_session_requise: boolean;
  statut: "ACTIF" | "INACTIF";
  solde_courant_tnd: string;
}

export interface PaymentAllocationRecord {
  id: string;
  tenant_id: string;
  reglement_id: string;
  facture_id: string;
  facture_reference: string;
  facture_date: Date;
  facture_echeance: Date;
  facture_net_a_payer_ttc: string;
  facture_reliquat_tnd: string;
  echeance_id: string | null;
  montant_impute_tnd: string;
  date_lettrage: Date;
  statut: AllocationStatus;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  motif_annulation: string | null;
  created_at: Date;
  created_by: string;
}

export interface WithholdingTaxRecord {
  id: string;
  tenant_id: string;
  reglement_id: string;
  taux_rs_pct: string;
  assiette_type: WithholdingTaxBase;
  montant_assiette_tnd: string;
  montant_rs_tnd: string;
  numero_certificat_rs: string | null;
  date_certificat_rs: Date | null;
  statut_certificat: WithholdingCertStatus;
  created_at: Date;
  updated_at: Date;
}

export interface CustomerPaymentRecord {
  id: string;
  tenant_id: string;
  numero_reglement: string;
  exercice_comptable: number;
  client_id: string;
  date_reglement: Date;
  mode_reglement: PaymentMethod;
  compte_tresorerie_id: string | null;
  session_caisse_id: string | null;
  montant_encaisse_tnd: string;
  montant_rs_tnd: string;
  montant_total_tnd: string;
  montant_lettre_tnd: string;
  solde_non_lettre_tnd: string;
  reference_piece: string | null;
  banque_emettrice: string | null;
  tireur: string | null;
  date_echeance_piece: Date | null;
  statut: PaymentStatus;
  alerte_plafond_especes: boolean;
  encours_libere_tnd: string;
  date_encaissement: Date | null;
  motif_rejet_id: string | null;
  motif_rejet: string | null;
  date_rejet: Date | null;
  frais_rejet_tnd: string | null;
  notes: string | null;
  montant_lettres_fr: string | null;
  montant_lettres_ar: string | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  client: PaymentCustomerSummary;
  compte: PaymentAccountSummary | null;
  withholding_tax: WithholdingTaxRecord | null;
  allocations: PaymentAllocationRecord[];
}

export interface UnpaidInvoiceRecord {
  id: string;
  reference_facture: string;
  date_facture: Date;
  date_echeance: Date;
  montant_ht: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  montant_avoirs_tnd: string;
  montant_regle_tnd: string;
  reliquat_tnd: string;
  statut_facture: InvoiceStatus;
  statut_reglement: PaymentSettlementStatus;
  modalite_paiement: {
    id: string;
    code: string;
    libelle_fr: string;
    mode_reglement: PaymentMethod;
    taux_rs_defaut: string;
  };
  echeancier: Array<{
    id: string;
    numero_tranche: number;
    date_echeance: Date;
    montant_tnd: string;
    montant_regle_tnd: string;
    statut: PaymentScheduleStatus;
  }>;
}

export interface TreasuryRuntimeParameters {
  plafond_especes_tnd: string;
  plafond_especes_mode: "ALERTE" | "BLOCAGE";
  rs_taux_defaut_pct: string;
  rs_assiette_defaut: WithholdingTaxBase;
  encours_liberation_cheque_traite: "A_LA_RECEPTION" | "A_L_ENCAISSEMENT";
}

export interface ListPaymentsFilter {
  page: number;
  limit: number;
  search?: string;
  client_id?: string;
  compte_tresorerie_id?: string;
  mode_reglement?: PaymentMethod;
  statut?: PaymentStatus;
  has_unallocated_balance?: boolean;
  withholding_cert_status?: WithholdingCertStatus;
  date_debut?: string;
  date_fin?: string;
}

export interface PaymentsKpiSummary {
  encaisse_mois_tnd: string;
  en_portefeuille_tnd: string;
  en_portefeuille_count: number;
  avances_non_lettrees_tnd: string;
  avances_non_lettrees_count: number;
  total_rs_tnd: string;
  rs_en_attente_count: number;
}

export interface CreatePaymentAtomicParams {
  tenantId: string;
  userId: string;
  exerciceComptable: number;
  clientId: string;
  dateReglement: Date;
  modeReglement: PaymentMethod;
  compteTresorerieId: string | null;
  sessionCaisseId: string | null;
  montantEncaisseMillimes: bigint;
  montantRsMillimes: bigint;
  montantTotalMillimes: bigint;
  referencePiece: string | null;
  banqueEmettrice: string | null;
  tireur: string | null;
  dateEcheancePiece: Date | null;
  statut: PaymentStatus;
  alertePlafondEspeces: boolean;
  encoursLibereMillimes: bigint;
  dateEncaissement: Date | null;
  notes: string | null;
  montantLettresFr: string;
  montantLettresAr: string;
  withholdingTax: {
    taux_rs_pct: string;
    assiette_type: WithholdingTaxBase;
    montant_assiette_tnd: string;
    montant_rs_tnd: string;
    numero_certificat_rs: string | null;
    date_certificat_rs: Date | null;
    statut_certificat: WithholdingCertStatus;
  } | null;
  allocations: Array<{
    facture_id: string;
    echeance_id: string | null;
    montant_impute_millimes: bigint;
  }>;
}

export interface AllocatePaymentAtomicParams {
  tenantId: string;
  userId: string;
  paymentId: string;
  allocations: Array<{
    facture_id: string;
    echeance_id: string | null;
    montant_impute_millimes: bigint;
  }>;
}

export interface DeallocatePaymentAtomicParams {
  tenantId: string;
  userId: string;
  paymentId: string;
  allocationId: string;
  motif: string;
}

export interface CancelPaymentAtomicParams {
  tenantId: string;
  userId: string;
  paymentId: string;
  motif: string;
}

export interface PaymentsRepository {
  list(
    tenantId: string,
    filter: ListPaymentsFilter
  ): Promise<{ items: CustomerPaymentRecord[]; total: number; kpis: PaymentsKpiSummary }>;
  findById(tenantId: string, id: string): Promise<CustomerPaymentRecord | null>;
  findCustomer(tenantId: string, customerId: string): Promise<PaymentCustomerSummary | null>;
  findAccount(tenantId: string, accountId: string): Promise<PaymentAccountSummary | null>;
  getRuntimeParameters(tenantId: string): Promise<TreasuryRuntimeParameters>;
  getCustomerUnpaidSummary(
    tenantId: string,
    customerId: string
  ): Promise<{
    customer: PaymentCustomerSummary;
    invoices: UnpaidInvoiceRecord[];
    advances: CustomerPaymentRecord[];
  } | null>;
  createPaymentAtomic(params: CreatePaymentAtomicParams): Promise<CustomerPaymentRecord>;
  allocatePaymentAtomic(
    params: AllocatePaymentAtomicParams
  ): Promise<{
    payment: CustomerPaymentRecord;
    createdAllocations: Array<{ allocation_id: string; invoice_id: string; montant_impute_tnd: string }>;
  }>;
  deallocatePaymentAtomic(
    params: DeallocatePaymentAtomicParams
  ): Promise<{
    payment: CustomerPaymentRecord;
    deallocated: { allocation_id: string; invoice_id: string; montant_desimpute_tnd: string };
  }>;
  updateWithholdingCertificate(
    tenantId: string,
    paymentId: string,
    userId: string,
    numeroCertificat: string,
    dateCertificat: Date
  ): Promise<CustomerPaymentRecord>;
  cancelPaymentAtomic(params: CancelPaymentAtomicParams): Promise<CustomerPaymentRecord>;
}

function formatPaymentNumber(year: number, seq: number): string {
  return `REG-${String(year)}-${String(seq).padStart(5, "0")}`;
}

const PAYMENT_INCLUDE = {
  client: {
    select: {
      id: true,
      code_client: true,
      raison_sociale: true,
      matricule_fiscal: true,
      encours_autorise_tnd: true,
      encours_consomme_tnd: true
    }
  },
  compte: {
    select: {
      id: true,
      code: true,
      libelle_fr: true,
      libelle_ar: true,
      type_compte: true,
      gestion_session_requise: true,
      statut: true,
      solde_courant_tnd: true
    }
  },
  withholding_tax: true,
  allocations: {
    orderBy: { created_at: "asc" as const },
    include: {
      facture: {
        select: {
          reference_facture: true,
          date_facture: true,
          date_echeance: true,
          net_a_payer_ttc: true,
          reliquat_tnd: true
        }
      }
    }
  }
} as const;

type RawPaymentWithInclude = Prisma.CustomerPaymentGetPayload<{ include: typeof PAYMENT_INCLUDE }>;

function mapPayment(row: RawPaymentWithInclude): CustomerPaymentRecord {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_reglement: row.numero_reglement,
    exercice_comptable: row.exercice_comptable,
    client_id: row.client_id,
    date_reglement: row.date_reglement,
    mode_reglement: row.mode_reglement,
    compte_tresorerie_id: row.compte_tresorerie_id,
    session_caisse_id: row.session_caisse_id,
    montant_encaisse_tnd: row.montant_encaisse_tnd.toFixed(3),
    montant_rs_tnd: row.montant_rs_tnd.toFixed(3),
    montant_total_tnd: row.montant_total_tnd.toFixed(3),
    montant_lettre_tnd: row.montant_lettre_tnd.toFixed(3),
    solde_non_lettre_tnd: row.solde_non_lettre_tnd.toFixed(3),
    reference_piece: row.reference_piece,
    banque_emettrice: row.banque_emettrice,
    tireur: row.tireur,
    date_echeance_piece: row.date_echeance_piece,
    statut: row.statut,
    alerte_plafond_especes: row.alerte_plafond_especes,
    encours_libere_tnd: row.encours_libere_tnd.toFixed(3),
    date_encaissement: row.date_encaissement,
    motif_rejet_id: row.motif_rejet_id,
    motif_rejet: row.motif_rejet,
    date_rejet: row.date_rejet,
    frais_rejet_tnd: row.frais_rejet_tnd ? row.frais_rejet_tnd.toFixed(3) : null,
    notes: row.notes,
    montant_lettres_fr: row.montant_lettres_fr,
    montant_lettres_ar: row.montant_lettres_ar,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    client: {
      id: row.client.id,
      code_client: row.client.code_client,
      raison_sociale: row.client.raison_sociale,
      matricule_fiscal: row.client.matricule_fiscal,
      encours_autorise_tnd: row.client.encours_autorise_tnd.toFixed(3),
      encours_consomme_tnd: row.client.encours_consomme_tnd.toFixed(3)
    },
    compte: row.compte
      ? {
          id: row.compte.id,
          code: row.compte.code,
          libelle_fr: row.compte.libelle_fr,
          libelle_ar: row.compte.libelle_ar,
          type_compte: row.compte.type_compte,
          gestion_session_requise: row.compte.gestion_session_requise,
          statut: row.compte.statut,
          solde_courant_tnd: row.compte.solde_courant_tnd.toFixed(3)
        }
      : null,
    withholding_tax: row.withholding_tax
      ? {
          id: row.withholding_tax.id,
          tenant_id: row.withholding_tax.tenant_id,
          reglement_id: row.withholding_tax.reglement_id,
          taux_rs_pct: row.withholding_tax.taux_rs_pct.toFixed(2),
          assiette_type: row.withholding_tax.assiette_type,
          montant_assiette_tnd: row.withholding_tax.montant_assiette_tnd.toFixed(3),
          montant_rs_tnd: row.withholding_tax.montant_rs_tnd.toFixed(3),
          numero_certificat_rs: row.withholding_tax.numero_certificat_rs,
          date_certificat_rs: row.withholding_tax.date_certificat_rs,
          statut_certificat: row.withholding_tax.statut_certificat,
          created_at: row.withholding_tax.created_at,
          updated_at: row.withholding_tax.updated_at
        }
      : null,
    allocations: row.allocations.map((al) => ({
      id: al.id,
      tenant_id: al.tenant_id,
      reglement_id: al.reglement_id,
      facture_id: al.facture_id,
      facture_reference: al.facture.reference_facture,
      facture_date: al.facture.date_facture,
      facture_echeance: al.facture.date_echeance,
      facture_net_a_payer_ttc: al.facture.net_a_payer_ttc.toFixed(3),
      facture_reliquat_tnd: al.facture.reliquat_tnd.toFixed(3),
      echeance_id: al.echeance_id,
      montant_impute_tnd: al.montant_impute_tnd.toFixed(3),
      date_lettrage: al.date_lettrage,
      statut: al.statut,
      cancelled_at: al.cancelled_at,
      cancelled_by: al.cancelled_by,
      motif_annulation: al.motif_annulation,
      created_at: al.created_at,
      created_by: al.created_by
    }))
  };
}

export class PrismaPaymentsRepository implements PaymentsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(
    tenantId: string,
    filter: ListPaymentsFilter
  ): Promise<{ items: CustomerPaymentRecord[]; total: number; kpis: PaymentsKpiSummary }> {
    const where: Prisma.CustomerPaymentWhereInput = {
      tenant_id: tenantId
    };
    if (filter.client_id) where.client_id = filter.client_id;
    if (filter.compte_tresorerie_id) where.compte_tresorerie_id = filter.compte_tresorerie_id;
    if (filter.mode_reglement) where.mode_reglement = filter.mode_reglement;
    if (filter.statut) where.statut = filter.statut;
    if (filter.has_unallocated_balance) {
      where.solde_non_lettre_tnd = { gt: 0 };
      where.statut = where.statut ?? { notIn: ["ANNULE", "IMPAYE"] };
    }
    if (filter.withholding_cert_status) {
      where.withholding_tax = { statut_certificat: filter.withholding_cert_status };
    }
    if (filter.date_debut || filter.date_fin) {
      where.date_reglement = {
        ...(filter.date_debut ? { gte: new Date(`${filter.date_debut}T00:00:00.000Z`) } : {}),
        ...(filter.date_fin ? { lte: new Date(`${filter.date_fin}T00:00:00.000Z`) } : {})
      };
    }
    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      where.OR = [
        { numero_reglement: { contains: q, mode: "insensitive" } },
        { reference_piece: { contains: q, mode: "insensitive" } },
        { client: { raison_sociale: { contains: q, mode: "insensitive" } } },
        { client: { code_client: { contains: q, mode: "insensitive" } } },
        { client: { matricule_fiscal: { contains: q, mode: "insensitive" } } }
      ];
    }

    const skip = (filter.page - 1) * filter.limit;
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [rows, total, allActive] = await Promise.all([
      this.prisma.customerPayment.findMany({
        where,
        include: PAYMENT_INCLUDE,
        orderBy: [{ date_reglement: "desc" }, { created_at: "desc" }],
        skip,
        take: filter.limit
      }),
      this.prisma.customerPayment.count({ where }),
      this.prisma.customerPayment.findMany({
        where: { tenant_id: tenantId, statut: { notIn: ["ANNULE", "IMPAYE"] } },
        select: {
          statut: true,
          date_reglement: true,
          montant_encaisse_tnd: true,
          montant_rs_tnd: true,
          solde_non_lettre_tnd: true,
          withholding_tax: { select: { statut_certificat: true } }
        }
      })
    ]);

    let encaisseMois = 0n;
    let enPortefeuille = 0n;
    let enPortefeuilleCount = 0;
    let avances = 0n;
    let avancesCount = 0;
    let totalRs = 0n;
    let rsEnAttenteCount = 0;

    for (const p of allActive) {
      const enc = tndToMillimesBigInt(p.montant_encaisse_tnd);
      const rs = tndToMillimesBigInt(p.montant_rs_tnd);
      const unalloc = tndToMillimesBigInt(p.solde_non_lettre_tnd);

      if (p.statut === "ENCAISSE" && p.date_reglement >= monthStart) {
        encaisseMois += enc;
      }
      if (p.statut === "EN_PORTEFEUILLE") {
        enPortefeuille += enc;
        enPortefeuilleCount += 1;
      }
      if (unalloc > 0n) {
        avances += unalloc;
        avancesCount += 1;
      }
      if (rs > 0n) {
        totalRs += rs;
        if (p.withholding_tax?.statut_certificat === "EN_ATTENTE") {
          rsEnAttenteCount += 1;
        }
      }
    }

    return {
      items: rows.map(mapPayment),
      total,
      kpis: {
        encaisse_mois_tnd: millimesBigIntToTnd(encaisseMois),
        en_portefeuille_tnd: millimesBigIntToTnd(enPortefeuille),
        en_portefeuille_count: enPortefeuilleCount,
        avances_non_lettrees_tnd: millimesBigIntToTnd(avances),
        avances_non_lettrees_count: avancesCount,
        total_rs_tnd: millimesBigIntToTnd(totalRs),
        rs_en_attente_count: rsEnAttenteCount
      }
    };
  }

  async findById(tenantId: string, id: string): Promise<CustomerPaymentRecord | null> {
    const row = await this.prisma.customerPayment.findFirst({
      where: { tenant_id: tenantId, id },
      include: PAYMENT_INCLUDE
    });
    return row ? mapPayment(row) : null;
  }

  async findCustomer(tenantId: string, customerId: string): Promise<PaymentCustomerSummary | null> {
    const row = await this.prisma.customer.findFirst({
      where: { tenant_id: tenantId, id: customerId },
      select: {
        id: true,
        code_client: true,
        raison_sociale: true,
        matricule_fiscal: true,
        encours_autorise_tnd: true,
        encours_consomme_tnd: true
      }
    });
    if (!row) return null;
    return {
      ...row,
      encours_autorise_tnd: row.encours_autorise_tnd.toFixed(3),
      encours_consomme_tnd: row.encours_consomme_tnd.toFixed(3)
    };
  }

  async findAccount(tenantId: string, accountId: string): Promise<PaymentAccountSummary | null> {
    const row = await this.prisma.treasuryAccount.findFirst({
      where: { tenant_id: tenantId, id: accountId },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        type_compte: true,
        gestion_session_requise: true,
        statut: true,
        solde_courant_tnd: true
      }
    });
    if (!row) return null;
    return {
      ...row,
      solde_courant_tnd: row.solde_courant_tnd.toFixed(3)
    };
  }

  async getRuntimeParameters(tenantId: string): Promise<TreasuryRuntimeParameters> {
    const rows = await this.prisma.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        code: {
          in: [
            "PLAFOND_PAIEMENT_ESPECES_TND",
            "PLAFOND_PAIEMENT_ESPECES_MODE",
            "RS_TAUX_DEFAUT_PCT",
            "RS_ASSIETTE_DEFAUT",
            "ENCOURS_LIBERATION_CHEQUE_TRAITE"
          ]
        }
      }
    });

    const map = new Map(rows.map((r) => [r.code, r]));
    const plafondParam = map.get("PLAFOND_PAIEMENT_ESPECES_TND");
    const modeParam = map.get("PLAFOND_PAIEMENT_ESPECES_MODE");
    const rsTauxParam = map.get("RS_TAUX_DEFAUT_PCT");
    const rsAssietteParam = map.get("RS_ASSIETTE_DEFAUT");
    const encoursParam = map.get("ENCOURS_LIBERATION_CHEQUE_TRAITE");

    return {
      plafond_especes_tnd: plafondParam?.valeur_numerique
        ? plafondParam.valeur_numerique.toFixed(3)
        : "5000.000",
      plafond_especes_mode: modeParam?.valeur_string === "BLOCAGE" ? "BLOCAGE" : "ALERTE",
      rs_taux_defaut_pct: rsTauxParam?.valeur_numerique
        ? rsTauxParam.valeur_numerique.toFixed(2)
        : "1.00",
      rs_assiette_defaut: rsAssietteParam?.valeur_string === "HT" ? "HT" : "TTC",
      encours_liberation_cheque_traite:
        encoursParam?.valeur_string === "A_L_ENCAISSEMENT"
          ? "A_L_ENCAISSEMENT"
          : "A_LA_RECEPTION"
    };
  }

  async getCustomerUnpaidSummary(
    tenantId: string,
    customerId: string
  ): Promise<{
    customer: PaymentCustomerSummary;
    invoices: UnpaidInvoiceRecord[];
    advances: CustomerPaymentRecord[];
  } | null> {
    const customer = await this.findCustomer(tenantId, customerId);
    if (!customer) return null;

    const [invoiceRows, advanceRows] = await Promise.all([
      this.prisma.salesInvoice.findMany({
        where: {
          tenant_id: tenantId,
          client_id: customerId,
          statut_facture: "VALIDEE",
          reliquat_tnd: { gt: 0 }
        },
        include: {
          modalite_paiement: {
            select: {
              id: true,
              code: true,
              libelle_fr: true,
              mode_reglement: true,
              taux_rs_defaut: true
            }
          },
          echeancier: {
            where: { statut: { not: "ANNULEE" } },
            orderBy: [{ date_echeance: "asc" }, { numero_tranche: "asc" }]
          }
        },
        orderBy: [{ date_echeance: "asc" }, { date_facture: "asc" }]
      }),
      this.prisma.customerPayment.findMany({
        where: {
          tenant_id: tenantId,
          client_id: customerId,
          solde_non_lettre_tnd: { gt: 0 },
          statut: { notIn: ["ANNULE", "IMPAYE"] }
        },
        include: PAYMENT_INCLUDE,
        orderBy: [{ date_reglement: "asc" }, { created_at: "asc" }]
      })
    ]);

    return {
      customer,
      invoices: invoiceRows.map((inv) => ({
        id: inv.id,
        reference_facture: inv.reference_facture,
        date_facture: inv.date_facture,
        date_echeance: inv.date_echeance,
        montant_ht: inv.montant_ht.toFixed(3),
        montant_ttc: inv.montant_ttc.toFixed(3),
        net_a_payer_ttc: inv.net_a_payer_ttc.toFixed(3),
        montant_avoirs_tnd: inv.montant_avoirs_tnd.toFixed(3),
        montant_regle_tnd: inv.montant_regle_tnd.toFixed(3),
        reliquat_tnd: inv.reliquat_tnd.toFixed(3),
        statut_facture: inv.statut_facture,
        statut_reglement: inv.statut_reglement,
        modalite_paiement: {
          id: inv.modalite_paiement.id,
          code: inv.modalite_paiement.code,
          libelle_fr: inv.modalite_paiement.libelle_fr,
          mode_reglement: inv.modalite_paiement.mode_reglement,
          taux_rs_defaut: inv.modalite_paiement.taux_rs_defaut.toFixed(2)
        },
        echeancier: inv.echeancier.map((tr) => ({
          id: tr.id,
          numero_tranche: tr.numero_tranche,
          date_echeance: tr.date_echeance,
          montant_tnd: tr.montant_tnd.toFixed(3),
          montant_regle_tnd: tr.montant_regle_tnd.toFixed(3),
          statut: tr.statut
        }))
      })),
      advances: advanceRows.map(mapPayment)
    };
  }

  private async applyAllocationsInTx(
    tx: Prisma.TransactionClient,
    params: {
      tenantId: string;
      userId: string;
      paymentId: string;
      clientId: string;
      availableBalanceMillimes: bigint;
      allocations: Array<{
        facture_id: string;
        echeance_id: string | null;
        montant_impute_millimes: bigint;
      }>;
    }
  ): Promise<{
    totalAllocatedMillimes: bigint;
    created: Array<{ allocation_id: string; invoice_id: string; montant_impute_tnd: string }>;
  }> {
    if (params.allocations.length === 0) {
      return { totalAllocatedMillimes: 0n, created: [] };
    }

    const totalRequested = params.allocations.reduce(
      (sum, item) => sum + item.montant_impute_millimes,
      0n
    );
    if (totalRequested > params.availableBalanceMillimes) {
      throw new AppError(
        400,
        "ERR-PAY-ALLOCATION-EXCEEDS-BALANCE",
        "La somme des montants imputés dépasse le solde disponible du règlement"
      );
    }

    // Lock invoices in deterministic id ASC order to prevent deadlocks
    const uniqueInvoiceIds = Array.from(new Set(params.allocations.map((a) => a.facture_id))).sort();
    for (const invId of uniqueInvoiceIds) {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "com_facture"
        WHERE "id" = ${invId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;
    }

    const invoices = await tx.salesInvoice.findMany({
      where: {
        tenant_id: params.tenantId,
        id: { in: uniqueInvoiceIds }
      },
      include: {
        echeancier: {
          where: { statut: { not: "ANNULEE" } },
          orderBy: [{ date_echeance: "asc" }, { numero_tranche: "asc" }]
        }
      }
    });

    const invoiceMap = new Map(invoices.map((inv) => [inv.id, inv]));
    const invoiceState = new Map<
      string,
      {
        netAPayer: bigint;
        avoirs: bigint;
        regle: bigint;
        reliquat: bigint;
        schedules: Array<{
          id: string;
          montant: bigint;
          regle: bigint;
        }>;
      }
    >();

    for (const invId of uniqueInvoiceIds) {
      const inv = invoiceMap.get(invId);
      if (!inv || inv.client_id !== params.clientId || inv.statut_facture !== "VALIDEE") {
        throw new AppError(
          400,
          "ERR-PAY-INVOICE-NOT-ELIGIBLE",
          "Facture introuvable, n'appartenant pas au client ou non éligible au lettrage"
        );
      }
      const reliquat = tndToMillimesBigInt(inv.reliquat_tnd);
      if (reliquat <= 0n) {
        throw new AppError(
          400,
          "ERR-PAY-INVOICE-NOT-ELIGIBLE",
          `La facture ${inv.reference_facture} n'a plus de reliquat à régler`
        );
      }
      invoiceState.set(invId, {
        netAPayer: tndToMillimesBigInt(inv.net_a_payer_ttc),
        avoirs: tndToMillimesBigInt(inv.montant_avoirs_tnd),
        regle: tndToMillimesBigInt(inv.montant_regle_tnd),
        reliquat,
        schedules: inv.echeancier.map((s) => ({
          id: s.id,
          montant: tndToMillimesBigInt(s.montant_tnd),
          regle: tndToMillimesBigInt(s.montant_regle_tnd)
        }))
      });
    }

    const created: Array<{ allocation_id: string; invoice_id: string; montant_impute_tnd: string }> =
      [];

    for (const alloc of params.allocations) {
      const state = invoiceState.get(alloc.facture_id)!;
      if (alloc.montant_impute_millimes <= 0n) {
        throw new AppError(400, "ERR-PAY-ALLOCATION-EXCEEDS-INVOICE", "Montant imputé invalide");
      }
      if (alloc.montant_impute_millimes > state.reliquat) {
        throw new AppError(
          400,
          "ERR-PAY-ALLOCATION-EXCEEDS-INVOICE",
          "Le montant imputé dépasse le reliquat disponible de la facture"
        );
      }

      if (alloc.echeance_id) {
        const target = state.schedules.find((s) => s.id === alloc.echeance_id);
        if (!target) {
          throw new AppError(
            400,
            "ERR-PAY-INVOICE-NOT-ELIGIBLE",
            "Tranche d'échéancier introuvable pour cette facture"
          );
        }
        const trancheRem = target.montant - target.regle;
        if (alloc.montant_impute_millimes > trancheRem) {
          throw new AppError(
            400,
            "ERR-PAY-ALLOCATION-EXCEEDS-INVOICE",
            "Le montant imputé dépasse le reliquat de la tranche d'échéancier ciblée"
          );
        }
        target.regle += alloc.montant_impute_millimes;
      } else {
        // FIFO distribution across schedules
        let remaining = alloc.montant_impute_millimes;
        for (const s of state.schedules) {
          if (remaining <= 0n) break;
          const trancheRem = s.montant - s.regle;
          if (trancheRem <= 0n) continue;
          const take = remaining < trancheRem ? remaining : trancheRem;
          s.regle += take;
          remaining -= take;
        }
      }

      state.regle += alloc.montant_impute_millimes;
      state.reliquat = state.netAPayer - state.avoirs - state.regle;
      if (state.reliquat < 0n) state.reliquat = 0n;

      const allocRow = await tx.paymentAllocation.create({
        data: {
          tenant_id: params.tenantId,
          reglement_id: params.paymentId,
          facture_id: alloc.facture_id,
          echeance_id: alloc.echeance_id,
          montant_impute_tnd: millimesBigIntToTnd(alloc.montant_impute_millimes),
          statut: "ACTIF",
          created_by: params.userId
        }
      });

      created.push({
        allocation_id: allocRow.id,
        invoice_id: alloc.facture_id,
        montant_impute_tnd: millimesBigIntToTnd(alloc.montant_impute_millimes)
      });
    }

    // Persist updated invoices and schedules
    for (const [invId, state] of invoiceState.entries()) {
      const nextSettlementStatus: PaymentSettlementStatus =
        state.reliquat === 0n && state.regle > 0n
          ? "REGLEE_TOTALEMENT"
          : state.regle > 0n
            ? "REGLEE_PARTIELLEMENT"
            : "NON_REGLEE";

      await tx.salesInvoice.update({
        where: { id: invId },
        data: {
          montant_regle_tnd: millimesBigIntToTnd(state.regle),
          reliquat_tnd: millimesBigIntToTnd(state.reliquat),
          statut_reglement: nextSettlementStatus,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });

      for (const s of state.schedules) {
        const sStatus: PaymentScheduleStatus =
          s.regle >= s.montant
            ? "REGLEE"
            : s.regle > 0n
              ? "REGLEE_PARTIELLEMENT"
              : "EN_ATTENTE";
        await tx.paymentSchedule.update({
          where: { id: s.id },
          data: {
            montant_regle_tnd: millimesBigIntToTnd(s.regle),
            statut: sStatus
          }
        });
      }
    }

    return {
      totalAllocatedMillimes: totalRequested,
      created
    };
  }

  private async reverseAllocationInTx(
    tx: Prisma.TransactionClient,
    params: {
      tenantId: string;
      userId: string;
      allocation: {
        id: string;
        facture_id: string;
        echeance_id: string | null;
        montant_impute_tnd: Prisma.Decimal;
      };
      motif: string;
    }
  ): Promise<bigint> {
    const amountMillimes = tndToMillimesBigInt(params.allocation.montant_impute_tnd);

    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "com_facture"
      WHERE "id" = ${params.allocation.facture_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
      FOR UPDATE
    `;

    const invoice = await tx.salesInvoice.findFirst({
      where: { tenant_id: params.tenantId, id: params.allocation.facture_id },
      include: {
        echeancier: {
          where: { statut: { not: "ANNULEE" } },
          orderBy: [{ date_echeance: "desc" }, { numero_tranche: "desc" }]
        }
      }
    });

    if (invoice) {
      const currentRegle = tndToMillimesBigInt(invoice.montant_regle_tnd);
      const nextRegle = currentRegle > amountMillimes ? currentRegle - amountMillimes : 0n;
      const netAPayer = tndToMillimesBigInt(invoice.net_a_payer_ttc);
      const avoirs = tndToMillimesBigInt(invoice.montant_avoirs_tnd);
      const nextReliquat = netAPayer - avoirs - nextRegle;
      const nextStatus: PaymentSettlementStatus =
        nextRegle === 0n
          ? "NON_REGLEE"
          : nextReliquat === 0n
            ? "REGLEE_TOTALEMENT"
            : "REGLEE_PARTIELLEMENT";

      await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: {
          montant_regle_tnd: millimesBigIntToTnd(nextRegle),
          reliquat_tnd: millimesBigIntToTnd(nextReliquat < 0n ? 0n : nextReliquat),
          statut_reglement: nextStatus,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });

      // Reverse schedules (target echeance_id or LIFO)
      if (params.allocation.echeance_id) {
        const target = invoice.echeancier.find((s) => s.id === params.allocation.echeance_id);
        if (target) {
          const cur = tndToMillimesBigInt(target.montant_regle_tnd);
          const next = cur > amountMillimes ? cur - amountMillimes : 0n;
          const sStatus: PaymentScheduleStatus =
            next === 0n ? "EN_ATTENTE" : "REGLEE_PARTIELLEMENT";
          await tx.paymentSchedule.update({
            where: { id: target.id },
            data: { montant_regle_tnd: millimesBigIntToTnd(next), statut: sStatus }
          });
        }
      } else {
        let remaining = amountMillimes;
        for (const s of invoice.echeancier) {
          if (remaining <= 0n) break;
          const cur = tndToMillimesBigInt(s.montant_regle_tnd);
          if (cur <= 0n) continue;
          const deduct = remaining < cur ? remaining : cur;
          const next = cur - deduct;
          remaining -= deduct;
          const sStatus: PaymentScheduleStatus =
            next === 0n ? "EN_ATTENTE" : "REGLEE_PARTIELLEMENT";
          await tx.paymentSchedule.update({
            where: { id: s.id },
            data: { montant_regle_tnd: millimesBigIntToTnd(next), statut: sStatus }
          });
        }
      }
    }

    await tx.paymentAllocation.update({
      where: { id: params.allocation.id },
      data: {
        statut: "ANNULE",
        cancelled_at: new Date(),
        cancelled_by: params.userId,
        motif_annulation: params.motif
      }
    });

    return amountMillimes;
  }

  async createPaymentAtomic(params: CreatePaymentAtomicParams): Promise<CustomerPaymentRecord> {
    return this.prisma.$transaction(async (tx) => {
      // 1. Sequential gapless numbering REG-YYYY-NNNNN
      const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
        INSERT INTO "com_sequence_document" ("id", "tenant_id", "document_type", "exercice", "dernier_numero", "updated_at")
        VALUES (${crypto.randomUUID()}::uuid, ${params.tenantId}::uuid, 'PAYMENT'::"SalesDocumentType", ${params.exerciceComptable}, 1, NOW())
        ON CONFLICT ("tenant_id", "document_type", "exercice")
        DO UPDATE SET
          "dernier_numero" = "com_sequence_document"."dernier_numero" + 1,
          "updated_at" = NOW()
        RETURNING "dernier_numero"
      `;
      const nextSeq = seqRows[0]?.dernier_numero ?? 1;
      const numeroReglement = formatPaymentNumber(params.exerciceComptable, nextSeq);

      // 2. Create payment record (initially unallocated, updated right after allocations)
      const createdPayment = await tx.customerPayment.create({
        data: {
          tenant_id: params.tenantId,
          numero_reglement: numeroReglement,
          exercice_comptable: params.exerciceComptable,
          client_id: params.clientId,
          date_reglement: params.dateReglement,
          mode_reglement: params.modeReglement,
          compte_tresorerie_id: params.compteTresorerieId,
          session_caisse_id: params.sessionCaisseId,
          montant_encaisse_tnd: millimesBigIntToTnd(params.montantEncaisseMillimes),
          montant_rs_tnd: millimesBigIntToTnd(params.montantRsMillimes),
          montant_total_tnd: millimesBigIntToTnd(params.montantTotalMillimes),
          montant_lettre_tnd: "0.000",
          solde_non_lettre_tnd: millimesBigIntToTnd(params.montantTotalMillimes),
          reference_piece: params.referencePiece,
          banque_emettrice: params.banqueEmettrice,
          tireur: params.tireur,
          date_echeance_piece: params.dateEcheancePiece,
          statut: params.statut,
          alerte_plafond_especes: params.alertePlafondEspeces,
          encours_libere_tnd: millimesBigIntToTnd(params.encoursLibereMillimes),
          date_encaissement: params.dateEncaissement,
          notes: params.notes,
          montant_lettres_fr: params.montantLettresFr,
          montant_lettres_ar: params.montantLettresAr,
          created_by: params.userId,
          updated_by: params.userId
        }
      });

      // 3. Create 1:1 WithholdingTax if present
      if (params.withholdingTax) {
        await tx.withholdingTax.create({
          data: {
            tenant_id: params.tenantId,
            reglement_id: createdPayment.id,
            taux_rs_pct: params.withholdingTax.taux_rs_pct,
            assiette_type: params.withholdingTax.assiette_type,
            montant_assiette_tnd: params.withholdingTax.montant_assiette_tnd,
            montant_rs_tnd: params.withholdingTax.montant_rs_tnd,
            numero_certificat_rs: params.withholdingTax.numero_certificat_rs,
            date_certificat_rs: params.withholdingTax.date_certificat_rs,
            statut_certificat: params.withholdingTax.statut_certificat,
            created_by: params.userId,
            updated_by: params.userId
          }
        });
      }

      // 4. Credit treasury account + immutable movement if ENCAISSE (ESPECES / VIREMENT)
      if (params.statut === "ENCAISSE" && params.compteTresorerieId) {
        const lockedAcc = await tx.$queryRaw<Array<{ solde_courant_tnd: string }>>`
          SELECT "solde_courant_tnd"::text
          FROM "ref_compte_tresorerie"
          WHERE "id" = ${params.compteTresorerieId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
          FOR UPDATE
        `;
        const soldeAvant = tndToMillimesBigInt(lockedAcc[0]?.solde_courant_tnd ?? "0.000");
        const soldeApres = soldeAvant + params.montantEncaisseMillimes;

        await tx.treasuryAccount.update({
          where: { id: params.compteTresorerieId },
          data: {
            solde_courant_tnd: millimesBigIntToTnd(soldeApres),
            updated_by: params.userId,
            version_lock: { increment: 1 }
          }
        });

        await tx.treasuryMovement.create({
          data: {
            tenant_id: params.tenantId,
            compte_tresorerie_id: params.compteTresorerieId,
            session_caisse_id: params.sessionCaisseId,
            reglement_id: createdPayment.id,
            type_mouvement: "ENCAISSEMENT",
            sens: "ENTREE",
            montant_tnd: millimesBigIntToTnd(params.montantEncaisseMillimes),
            solde_avant_tnd: millimesBigIntToTnd(soldeAvant),
            solde_apres_tnd: millimesBigIntToTnd(soldeApres),
            date_mouvement: params.dateReglement,
            reference_externe: numeroReglement,
            motif: params.notes,
            created_by: params.userId
          }
        });
      }

      // 5. Apply initial allocations if provided
      if (params.allocations.length > 0) {
        const { totalAllocatedMillimes } = await this.applyAllocationsInTx(tx, {
          tenantId: params.tenantId,
          userId: params.userId,
          paymentId: createdPayment.id,
          clientId: params.clientId,
          availableBalanceMillimes: params.montantTotalMillimes,
          allocations: params.allocations
        });

        await tx.customerPayment.update({
          where: { id: createdPayment.id },
          data: {
            montant_lettre_tnd: millimesBigIntToTnd(totalAllocatedMillimes),
            solde_non_lettre_tnd: millimesBigIntToTnd(
              params.montantTotalMillimes - totalAllocatedMillimes
            )
          }
        });
      }

      // 6. Update customer encours_consomme_tnd atomically under FOR UPDATE
      if (params.encoursLibereMillimes > 0n) {
        const lockedClients = await tx.$queryRaw<Array<{ encours_consomme_tnd: string }>>`
          SELECT "encours_consomme_tnd"::text
          FROM "ref_client"
          WHERE "id" = ${params.clientId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
          FOR UPDATE
        `;
        const currentEncours = tndToMillimesBigInt(
          lockedClients[0]?.encours_consomme_tnd ?? "0.000"
        );
        const nextEncours =
          currentEncours > params.encoursLibereMillimes
            ? currentEncours - params.encoursLibereMillimes
            : 0n;

        await tx.customer.update({
          where: { id: params.clientId },
          data: {
            encours_consomme_tnd: millimesBigIntToTnd(nextEncours),
            updated_by: params.userId,
            version_lock: { increment: 1 }
          }
        });
      }

      const full = await tx.customerPayment.findUniqueOrThrow({
        where: { id: createdPayment.id },
        include: PAYMENT_INCLUDE
      });
      return mapPayment(full);
    });
  }

  async allocatePaymentAtomic(params: AllocatePaymentAtomicParams): Promise<{
    payment: CustomerPaymentRecord;
    createdAllocations: Array<{
      allocation_id: string;
      invoice_id: string;
      montant_impute_tnd: string;
    }>;
  }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "com_reglement"
        WHERE "id" = ${params.paymentId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;

      const payment = await tx.customerPayment.findFirst({
        where: { tenant_id: params.tenantId, id: params.paymentId }
      });
      if (!payment) {
        throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
      }
      if (payment.statut === "ANNULE" || payment.statut === "IMPAYE") {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Impossible de lettrer un règlement annulé ou impayé"
        );
      }

      const available = tndToMillimesBigInt(payment.solde_non_lettre_tnd);
      if (available <= 0n) {
        throw new AppError(
          400,
          "ERR-PAY-ALLOCATION-EXCEEDS-BALANCE",
          "Ce règlement ne dispose d'aucun solde non lettré"
        );
      }

      const { totalAllocatedMillimes, created } = await this.applyAllocationsInTx(tx, {
        tenantId: params.tenantId,
        userId: params.userId,
        paymentId: payment.id,
        clientId: payment.client_id,
        availableBalanceMillimes: available,
        allocations: params.allocations
      });

      const currentLettre = tndToMillimesBigInt(payment.montant_lettre_tnd);
      const nextLettre = currentLettre + totalAllocatedMillimes;
      const nextNonLettre = available - totalAllocatedMillimes;

      await tx.customerPayment.update({
        where: { id: payment.id },
        data: {
          montant_lettre_tnd: millimesBigIntToTnd(nextLettre),
          solde_non_lettre_tnd: millimesBigIntToTnd(nextNonLettre),
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });

      const full = await tx.customerPayment.findUniqueOrThrow({
        where: { id: payment.id },
        include: PAYMENT_INCLUDE
      });

      return {
        payment: mapPayment(full),
        createdAllocations: created
      };
    });
  }

  async deallocatePaymentAtomic(params: DeallocatePaymentAtomicParams): Promise<{
    payment: CustomerPaymentRecord;
    deallocated: { allocation_id: string; invoice_id: string; montant_desimpute_tnd: string };
  }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "com_reglement"
        WHERE "id" = ${params.paymentId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;

      const payment = await tx.customerPayment.findFirst({
        where: { tenant_id: params.tenantId, id: params.paymentId }
      });
      if (!payment) {
        throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
      }
      if (payment.statut === "ANNULE" || payment.statut === "IMPAYE") {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Impossible de délettrer un règlement annulé ou impayé"
        );
      }

      const allocation = await tx.paymentAllocation.findFirst({
        where: {
          tenant_id: params.tenantId,
          reglement_id: payment.id,
          id: params.allocationId,
          statut: "ACTIF"
        }
      });
      if (!allocation) {
        throw new AppError(404, "NOT_FOUND", "Ligne de lettrage active introuvable");
      }

      const amountMillimes = await this.reverseAllocationInTx(tx, {
        tenantId: params.tenantId,
        userId: params.userId,
        allocation,
        motif: params.motif
      });

      const currentLettre = tndToMillimesBigInt(payment.montant_lettre_tnd);
      const nextLettre = currentLettre > amountMillimes ? currentLettre - amountMillimes : 0n;
      const total = tndToMillimesBigInt(payment.montant_total_tnd);
      const nextNonLettre = total - nextLettre;

      await tx.customerPayment.update({
        where: { id: payment.id },
        data: {
          montant_lettre_tnd: millimesBigIntToTnd(nextLettre),
          solde_non_lettre_tnd: millimesBigIntToTnd(nextNonLettre),
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });

      const full = await tx.customerPayment.findUniqueOrThrow({
        where: { id: payment.id },
        include: PAYMENT_INCLUDE
      });

      return {
        payment: mapPayment(full),
        deallocated: {
          allocation_id: allocation.id,
          invoice_id: allocation.facture_id,
          montant_desimpute_tnd: millimesBigIntToTnd(amountMillimes)
        }
      };
    });
  }

  async updateWithholdingCertificate(
    tenantId: string,
    paymentId: string,
    userId: string,
    numeroCertificat: string,
    dateCertificat: Date
  ): Promise<CustomerPaymentRecord> {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.customerPayment.findFirst({
        where: { tenant_id: tenantId, id: paymentId },
        include: { withholding_tax: true }
      });
      if (!payment) {
        throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
      }
      if (!payment.withholding_tax) {
        throw new AppError(
          404,
          "ERR-PAY-WITHHOLDING-NOT-FOUND",
          "Ce règlement ne comporte pas de retenue à la source"
        );
      }

      await tx.withholdingTax.update({
        where: { id: payment.withholding_tax.id },
        data: {
          numero_certificat_rs: numeroCertificat,
          date_certificat_rs: dateCertificat,
          statut_certificat: "RECU",
          updated_by: userId,
          version_lock: { increment: 1 }
        }
      });

      const full = await tx.customerPayment.findUniqueOrThrow({
        where: { id: payment.id },
        include: PAYMENT_INCLUDE
      });
      return mapPayment(full);
    });
  }

  async cancelPaymentAtomic(params: CancelPaymentAtomicParams): Promise<CustomerPaymentRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "com_reglement"
        WHERE "id" = ${params.paymentId}::uuid AND "tenant_id" = ${params.tenantId}::uuid
        FOR UPDATE
      `;

      const payment = await tx.customerPayment.findFirst({
        where: { tenant_id: params.tenantId, id: params.paymentId },
        include: {
          allocations: { where: { statut: "ACTIF" } }
        }
      });
      if (!payment) {
        throw new AppError(404, "NOT_FOUND", "Règlement introuvable");
      }

      const canCancel =
        payment.statut === "EN_PORTEFEUILLE" ||
        (payment.statut === "ENCAISSE" &&
          (payment.mode_reglement === "ESPECES" || payment.mode_reglement === "VIREMENT"));

      if (!canCancel) {
        throw new AppError(
          409,
          "ERR-PAY-INVALID-TRANSITION",
          "Ce règlement ne peut pas être annulé dans son statut actuel"
        );
      }

      // 1. Reverse all active allocations
      for (const alloc of payment.allocations) {
        await this.reverseAllocationInTx(tx, {
          tenantId: params.tenantId,
          userId: params.userId,
          allocation: alloc,
          motif: params.motif
        });
      }

      // 2. Compensate treasury movement if previously ENCAISSE
      if (payment.statut === "ENCAISSE" && payment.compte_tresorerie_id) {
        const lockedAcc = await tx.$queryRaw<Array<{ solde_courant_tnd: string }>>`
          SELECT "solde_courant_tnd"::text
          FROM "ref_compte_tresorerie"
          WHERE "id" = ${payment.compte_tresorerie_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
          FOR UPDATE
        `;
        const soldeAvant = tndToMillimesBigInt(lockedAcc[0]?.solde_courant_tnd ?? "0.000");
        const amountEnc = tndToMillimesBigInt(payment.montant_encaisse_tnd);
        const soldeApres = soldeAvant - amountEnc;

        await tx.treasuryAccount.update({
          where: { id: payment.compte_tresorerie_id },
          data: {
            solde_courant_tnd: millimesBigIntToTnd(soldeApres),
            updated_by: params.userId,
            version_lock: { increment: 1 }
          }
        });

        await tx.treasuryMovement.create({
          data: {
            tenant_id: params.tenantId,
            compte_tresorerie_id: payment.compte_tresorerie_id,
            session_caisse_id: payment.session_caisse_id,
            reglement_id: payment.id,
            type_mouvement: "REJET_IMPAYE",
            sens: "SORTIE",
            montant_tnd: millimesBigIntToTnd(amountEnc),
            solde_avant_tnd: millimesBigIntToTnd(soldeAvant),
            solde_apres_tnd: millimesBigIntToTnd(soldeApres),
            date_mouvement: new Date(),
            reference_externe: payment.numero_reglement,
            motif: `Annulation règlement : ${params.motif}`,
            created_by: params.userId
          }
        });
      }

      // 3. Restore customer encours_consomme_tnd
      const encoursLibere = tndToMillimesBigInt(payment.encours_libere_tnd);
      if (encoursLibere > 0n) {
        const lockedClients = await tx.$queryRaw<Array<{ encours_consomme_tnd: string }>>`
          SELECT "encours_consomme_tnd"::text
          FROM "ref_client"
          WHERE "id" = ${payment.client_id}::uuid AND "tenant_id" = ${params.tenantId}::uuid
          FOR UPDATE
        `;
        const currentEncours = tndToMillimesBigInt(
          lockedClients[0]?.encours_consomme_tnd ?? "0.000"
        );
        await tx.customer.update({
          where: { id: payment.client_id },
          data: {
            encours_consomme_tnd: millimesBigIntToTnd(currentEncours + encoursLibere),
            updated_by: params.userId,
            version_lock: { increment: 1 }
          }
        });
      }

      await tx.customerPayment.update({
        where: { id: payment.id },
        data: {
          statut: "ANNULE",
          montant_lettre_tnd: "0.000",
          solde_non_lettre_tnd: "0.000",
          encours_libere_tnd: "0.000",
          motif_rejet: params.motif,
          updated_by: params.userId,
          version_lock: { increment: 1 }
        }
      });

      const full = await tx.customerPayment.findUniqueOrThrow({
        where: { id: payment.id },
        include: PAYMENT_INCLUDE
      });
      return mapPayment(full);
    });
  }
}
