import crypto from "node:crypto";
import type {
  LineDiscountType,
  Prisma,
  PrismaClient,
  SupplierCreditNoteStatus,
  SupplierInvoiceStatus,
  SupplierVatRegime
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  formatIsoDateOnly,
  type LinkedDocumentsGroup
} from "../../lib/document-links.js";
import {
  DEFAULT_PURCHASING_FISCAL_PARAMS,
  formatIsoDateOnlyStrict,
  percentStringToBps,
  type PurchasingFiscalParams
} from "../../lib/purchasing-fiscal.js";
import { formatScaled3, parseScaled3 } from "../../lib/stock-cump.js";
import type { StockTx } from "../inventory/inventory.repository.js";
import type {
  PurchasingArticleInfo,
  PurchasingSupplierInfo,
  PurchasingVatRateInfo,
  PurchasingWarehouseInfo
} from "../purchase-orders/purchase-orders.repository.js";

export interface InvoiceForCreditNoteRecord {
  id: string;
  numero_interne: string;
  numero_facture_fournisseur: string;
  fournisseur_id: string;
  depot_id: string | null;
  statut: SupplierInvoiceStatus;
  net_a_payer_ttc: string;
  reliquat_tnd: string;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  lignes: Array<{
    id: string;
    article_id: string | null;
    code_article_snapshot: string;
    designation_snapshot_fr: string;
    designation_snapshot_ar: string | null;
    unite_code_snapshot: string;
    quantite: string;
    prix_unitaire_ht: string;
    discount_type: LineDiscountType;
    taux_remise_pct: string;
    remise_fixe_tnd: string;
    soumis_fodec: boolean;
    tva_id: string;
  }>;
}

export interface SupplierCreditNoteLineRecord {
  id: string;
  avoir_id: string;
  facture_ligne_id: string | null;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
  brut_ht: string;
  montant_remise: string;
  net_ht: string;
  montant_fodec: string;
  base_tva: string;
  montant_tva: string;
  montant_ttc: string;
}

export interface SupplierCreditNoteRecord {
  id: string;
  tenant_id: string;
  numero_interne: string;
  has_legal_number: boolean;
  numero_avoir_fournisseur: string | null;
  exercice_comptable: number;
  fournisseur_id: string;
  fournisseur: {
    id: string;
    code: string;
    raison_sociale: string;
    regime_tva: SupplierVatRegime;
  };
  facture_origine_id: string | null;
  facture_origine: {
    id: string;
    numero_interne: string;
    numero_facture_fournisseur: string;
    date_facture: string;
    statut: SupplierInvoiceStatus;
    net_a_payer_ttc: string;
  } | null;
  date_avoir: string;
  motif: string;
  retour_stock: boolean;
  depot_id: string | null;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  stock_mouvement_genere: boolean;
  rembourser_timbre: boolean;
  accounting_sign: number;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal: string;
  montant_ttc: string;
  ventilation_tva_json: unknown;
  fournisseur_snapshot_json: unknown;
  statut: SupplierCreditNoteStatus;
  validated_by: string | null;
  validated_at: Date | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  lignes: SupplierCreditNoteLineRecord[];
  documentsLies: LinkedDocumentsGroup;
}

export interface ListSupplierCreditNotesFilter {
  fournisseur_id?: string;
  facture_origine_id?: string;
  statut?: SupplierCreditNoteStatus;
  date_from?: string;
  date_to?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateSupplierCreditNoteLineRepoInput {
  facture_ligne_id: string | null;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  quantite: string;
  prix_unitaire_ht: string;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
  tva_code_snapshot: string;
  taux_tva_theorique: string;
  taux_tva_effectif: string;
  brut_ht: string;
  montant_remise: string;
  net_ht: string;
  montant_fodec: string;
  base_tva: string;
  montant_tva: string;
  montant_ttc: string;
}

export interface CreateSupplierCreditNoteRepoInput {
  numero_interne: string;
  numero_avoir_fournisseur: string | null;
  exercice_comptable: number;
  fournisseur_id: string;
  facture_origine_id: string | null;
  date_avoir: Date;
  motif: string;
  retour_stock: boolean;
  depot_id: string | null;
  rembourser_timbre: boolean;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  timbre_fiscal: string;
  montant_ttc: string;
  ventilation_tva_json: Prisma.InputJsonValue;
  fournisseur_snapshot_json: Prisma.InputJsonValue;
  created_by: string;
  lignes: CreateSupplierCreditNoteLineRepoInput[];
}

export interface UpdateSupplierCreditNoteRepoInput
  extends Omit<CreateSupplierCreditNoteRepoInput, "numero_interne" | "created_by"> {
  updated_by: string;
}

export interface SupplierCreditNotesRepository {
  runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T>;
  findFiscalParams(tenantId: string, tx?: StockTx): Promise<PurchasingFiscalParams>;
  findSupplierById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<PurchasingSupplierInfo | null>;
  findWarehouseById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<PurchasingWarehouseInfo | null>;
  findArticlesByIds(
    tenantId: string,
    ids: string[],
    tx?: StockTx
  ): Promise<PurchasingArticleInfo[]>;
  findVatRatesByIds(
    tenantId: string,
    ids: string[],
    tx?: StockTx
  ): Promise<PurchasingVatRateInfo[]>;
  findInvoiceForCreditNote(
    tenantId: string,
    invoiceId: string,
    tx?: StockTx
  ): Promise<InvoiceForCreditNoteRecord | null>;
  sumValidatedCreditNotesForInvoice(
    tenantId: string,
    invoiceId: string,
    tx?: StockTx
  ): Promise<string>;
  existsActiveSupplierCreditNoteNumber(
    tenantId: string,
    supplierId: string,
    numeroAvoirFournisseur: string,
    excludeId?: string,
    tx?: StockTx
  ): Promise<boolean>;
  findAll(
    tenantId: string,
    filter: ListSupplierCreditNotesFilter
  ): Promise<{ items: SupplierCreditNoteRecord[]; total: number }>;
  findById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<SupplierCreditNoteRecord | null>;
  createDraft(
    tenantId: string,
    input: CreateSupplierCreditNoteRepoInput,
    tx?: StockTx
  ): Promise<SupplierCreditNoteRecord>;
  updateDraft(
    tenantId: string,
    id: string,
    input: UpdateSupplierCreditNoteRepoInput,
    tx?: StockTx
  ): Promise<SupplierCreditNoteRecord>;
  cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    tx?: StockTx
  ): Promise<SupplierCreditNoteRecord>;
  allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string>;
  applyCreditNoteToInvoiceBalance(
    tx: StockTx,
    tenantId: string,
    invoiceId: string,
    creditNoteTtc: string,
    userId: string
  ): Promise<void>;
  markValidated(
    tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_interne: string;
      stock_mouvement_genere: boolean;
      validated_by: string;
      validated_at: Date;
    }
  ): Promise<SupplierCreditNoteRecord>;
}

const CN_INCLUDE = {
  fournisseur: {
    select: { id: true, code: true, raison_sociale: true, regime_tva: true }
  },
  facture_origine: {
    select: {
      id: true,
      numero_interne: true,
      numero_facture_fournisseur: true,
      date_facture: true,
      statut: true,
      net_a_payer_ttc: true
    }
  },
  depot: {
    select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
  },
  lignes: {
    orderBy: { ordre: "asc" as const }
  }
} as const;

type PrismaSupplierCreditNoteRow = Prisma.SupplierCreditNoteGetPayload<{
  include: typeof CN_INCLUDE;
}>;

function toFixed3(value: Prisma.Decimal | string | number): string {
  if (typeof value === "string") return formatScaled3(parseScaled3(value));
  if (typeof value === "number") return formatScaled3(parseScaled3(value.toFixed(3)));
  return formatScaled3(parseScaled3(value.toFixed(3)));
}

function toFixed2(value: Prisma.Decimal | string | number): string {
  if (typeof value === "number") return value.toFixed(2);
  return Number(value.toString()).toFixed(2);
}

function mapCreditNote(row: PrismaSupplierCreditNoteRow): SupplierCreditNoteRecord {
  const docs = createEmptyLinkedDocuments();
  docs.tiers.push({
    docType: "SUPPLIER",
    id: row.fournisseur.id,
    numero: row.fournisseur.raison_sociale,
    extra: { codeTiers: row.fournisseur.code }
  });
  if (row.facture_origine) {
    docs.amont.push({
      docType: "SUPPLIER_INVOICE",
      id: row.facture_origine.id,
      numero: row.facture_origine.numero_interne,
      date: formatIsoDateOnly(row.facture_origine.date_facture),
      statut: row.facture_origine.statut,
      montantTnd: toFixed3(row.facture_origine.net_a_payer_ttc),
      extra: { numeroPiece: row.facture_origine.numero_facture_fournisseur }
    });
  }

  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_interne: row.numero_interne,
    has_legal_number: row.has_legal_number,
    numero_avoir_fournisseur: row.numero_avoir_fournisseur,
    exercice_comptable: row.exercice_comptable,
    fournisseur_id: row.fournisseur_id,
    fournisseur: row.fournisseur,
    facture_origine_id: row.facture_origine_id,
    facture_origine: row.facture_origine
      ? {
          id: row.facture_origine.id,
          numero_interne: row.facture_origine.numero_interne,
          numero_facture_fournisseur: row.facture_origine.numero_facture_fournisseur,
          date_facture: formatIsoDateOnlyStrict(row.facture_origine.date_facture),
          statut: row.facture_origine.statut,
          net_a_payer_ttc: toFixed3(row.facture_origine.net_a_payer_ttc)
        }
      : null,
    date_avoir: formatIsoDateOnlyStrict(row.date_avoir),
    motif: row.motif,
    retour_stock: row.retour_stock,
    depot_id: row.depot_id,
    depot: row.depot,
    stock_mouvement_genere: row.stock_mouvement_genere,
    rembourser_timbre: row.rembourser_timbre,
    accounting_sign: row.accounting_sign,
    vat_suspension_applied: row.vat_suspension_applied,
    vat_suspension_cert_number: row.vat_suspension_cert_number,
    vat_suspension_po_ref: row.vat_suspension_po_ref,
    montant_brut_ht: toFixed3(row.montant_brut_ht),
    total_remise: toFixed3(row.total_remise),
    montant_ht: toFixed3(row.montant_ht),
    montant_fodec: toFixed3(row.montant_fodec),
    total_base_tva: toFixed3(row.total_base_tva),
    montant_tva: toFixed3(row.montant_tva),
    total_tva_suspendue: toFixed3(row.total_tva_suspendue),
    timbre_fiscal: toFixed3(row.timbre_fiscal),
    montant_ttc: toFixed3(row.montant_ttc),
    ventilation_tva_json: row.ventilation_tva_json,
    fournisseur_snapshot_json: row.fournisseur_snapshot_json,
    statut: row.statut,
    validated_by: row.validated_by,
    validated_at: row.validated_at,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    lignes: row.lignes.map((l) => ({
      id: l.id,
      avoir_id: l.avoir_id,
      facture_ligne_id: l.facture_ligne_id,
      ordre: l.ordre,
      article_id: l.article_id,
      code_article_snapshot: l.code_article_snapshot,
      designation_snapshot_fr: l.designation_snapshot_fr,
      designation_snapshot_ar: l.designation_snapshot_ar,
      unite_code_snapshot: l.unite_code_snapshot,
      quantite: toFixed3(l.quantite),
      prix_unitaire_ht: toFixed3(l.prix_unitaire_ht),
      discount_type: l.discount_type,
      taux_remise_pct: toFixed2(l.taux_remise_pct),
      remise_fixe_tnd: toFixed3(l.remise_fixe_tnd),
      soumis_fodec: l.soumis_fodec,
      tva_id: l.tva_id,
      tva_code_snapshot: l.tva_code_snapshot,
      taux_tva_theorique: toFixed2(l.taux_tva_theorique),
      taux_tva_effectif: toFixed2(l.taux_tva_effectif),
      brut_ht: toFixed3(l.brut_ht),
      montant_remise: toFixed3(l.montant_remise),
      net_ht: toFixed3(l.net_ht),
      montant_fodec: toFixed3(l.montant_fodec),
      base_tva: toFixed3(l.base_tva),
      montant_tva: toFixed3(l.montant_tva),
      montant_ttc: toFixed3(l.montant_ttc)
    })),
    documentsLies: docs
  };
}

export class PrismaSupplierCreditNotesRepository implements SupplierCreditNotesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async runInTransaction<T>(fn: (tx: StockTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx));
  }

  async findFiscalParams(tenantId: string, tx?: StockTx): Promise<PurchasingFiscalParams> {
    const db = tx ?? this.prisma;
    const rows = await db.generalParameter.findMany({
      where: {
        tenant_id: tenantId,
        code: { in: ["FODEC_RATE_PCT", "TAUX_FODEC", "TIMBRE_FISCAL_TND", "TIMBRE_FISCAL"] }
      },
      select: { code: true, valeur_numerique: true, valeur_string: true }
    });
    let fodecRateBps = DEFAULT_PURCHASING_FISCAL_PARAMS.fodecRateBps;
    let stampDutyMillimes = DEFAULT_PURCHASING_FISCAL_PARAMS.stampDutyMillimes;
    for (const r of rows) {
      const val = r.valeur_numerique?.toString() ?? r.valeur_string;
      if (!val) continue;
      if (r.code === "FODEC_RATE_PCT" || r.code === "TAUX_FODEC") {
        fodecRateBps = percentStringToBps(val);
      } else if (r.code === "TIMBRE_FISCAL_TND" || r.code === "TIMBRE_FISCAL") {
        stampDutyMillimes = Number(parseScaled3(val));
      }
    }
    return { fodecRateBps, stampDutyMillimes };
  }

  async findSupplierById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<PurchasingSupplierInfo | null> {
    const db = tx ?? this.prisma;
    return db.supplier.findFirst({
      where: { tenant_id: tenantId, id },
      select: {
        id: true,
        code: true,
        raison_sociale: true,
        matricule_fiscal: true,
        registre_rne: true,
        categorie_fournisseur: true,
        regime_tva: true,
        delai_paiement_jours: true,
        devise_defaut: true,
        email: true,
        telephone: true,
        adresse: true,
        statut: true
      }
    });
  }

  async findWarehouseById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<PurchasingWarehouseInfo | null> {
    const db = tx ?? this.prisma;
    return db.warehouse.findFirst({
      where: { tenant_id: tenantId, id },
      select: {
        id: true,
        code: true,
        libelle_fr: true,
        libelle_ar: true,
        est_defaut: true,
        statut: true
      }
    });
  }

  async findArticlesByIds(
    tenantId: string,
    ids: string[],
    tx?: StockTx
  ): Promise<PurchasingArticleInfo[]> {
    if (ids.length === 0) return [];
    const db = tx ?? this.prisma;
    const rows = await db.articleService.findMany({
      where: { tenant_id: tenantId, id: { in: ids } },
      select: {
        id: true,
        code: true,
        designation_fr: true,
        designation_ar: true,
        soumis_fodec: true,
        mode_gestion_stock: true,
        statut: true,
        unite: { select: { code: true } },
        famille: { select: { tva_defaut_id: true } }
      }
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      designation_fr: r.designation_fr,
      designation_ar: r.designation_ar,
      unite_code: r.unite.code,
      soumis_fodec: r.soumis_fodec,
      mode_gestion_stock: r.mode_gestion_stock,
      tva_defaut_id: r.famille.tva_defaut_id,
      statut: r.statut
    }));
  }

  async findVatRatesByIds(
    tenantId: string,
    ids: string[],
    tx?: StockTx
  ): Promise<PurchasingVatRateInfo[]> {
    if (ids.length === 0) return [];
    const db = tx ?? this.prisma;
    const rows = await db.vatRate.findMany({
      where: { tenant_id: tenantId, id: { in: ids } },
      select: { id: true, code: true, taux: true, statut: true }
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      taux: toFixed2(r.taux),
      statut: r.statut
    }));
  }

  async findInvoiceForCreditNote(
    tenantId: string,
    invoiceId: string,
    tx?: StockTx
  ): Promise<InvoiceForCreditNoteRecord | null> {
    const db = tx ?? this.prisma;
    const row = await db.supplierInvoice.findFirst({
      where: { tenant_id: tenantId, id: invoiceId },
      include: { lignes: { orderBy: { ordre: "asc" } } }
    });
    if (!row) return null;
    return {
      id: row.id,
      numero_interne: row.numero_interne,
      numero_facture_fournisseur: row.numero_facture_fournisseur,
      fournisseur_id: row.fournisseur_id,
      depot_id: row.depot_id,
      statut: row.statut,
      net_a_payer_ttc: toFixed3(row.net_a_payer_ttc),
      reliquat_tnd: toFixed3(row.reliquat_tnd),
      vat_suspension_applied: row.vat_suspension_applied,
      vat_suspension_cert_number: row.vat_suspension_cert_number,
      vat_suspension_po_ref: row.vat_suspension_po_ref,
      lignes: row.lignes.map((l) => ({
        id: l.id,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        unite_code_snapshot: l.unite_code_snapshot,
        quantite: toFixed3(l.quantite),
        prix_unitaire_ht: toFixed3(l.prix_unitaire_ht),
        discount_type: l.discount_type,
        taux_remise_pct: toFixed2(l.taux_remise_pct),
        remise_fixe_tnd: toFixed3(l.remise_fixe_tnd),
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }))
    };
  }

  async sumValidatedCreditNotesForInvoice(
    tenantId: string,
    invoiceId: string,
    tx?: StockTx
  ): Promise<string> {
    const db = tx ?? this.prisma;
    const rows = await db.supplierCreditNote.findMany({
      where: {
        tenant_id: tenantId,
        facture_origine_id: invoiceId,
        statut: "VALIDEE"
      },
      select: { montant_ttc: true }
    });
    let total = 0n;
    for (const r of rows) {
      total += parseScaled3(toFixed3(r.montant_ttc));
    }
    return formatScaled3(total);
  }

  async existsActiveSupplierCreditNoteNumber(
    tenantId: string,
    supplierId: string,
    numeroAvoirFournisseur: string,
    excludeId?: string,
    tx?: StockTx
  ): Promise<boolean> {
    const db = tx ?? this.prisma;
    const count = await db.supplierCreditNote.count({
      where: {
        tenant_id: tenantId,
        fournisseur_id: supplierId,
        numero_avoir_fournisseur: numeroAvoirFournisseur,
        statut: { not: "ANNULEE" },
        ...(excludeId ? { id: { not: excludeId } } : {})
      }
    });
    return count > 0;
  }

  async findAll(
    tenantId: string,
    filter: ListSupplierCreditNotesFilter
  ): Promise<{ items: SupplierCreditNoteRecord[]; total: number }> {
    const where: Prisma.SupplierCreditNoteWhereInput = {
      tenant_id: tenantId,
      ...(filter.fournisseur_id ? { fournisseur_id: filter.fournisseur_id } : {}),
      ...(filter.facture_origine_id ? { facture_origine_id: filter.facture_origine_id } : {}),
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.date_from || filter.date_to
        ? {
            date_avoir: {
              ...(filter.date_from ? { gte: new Date(`${filter.date_from}T00:00:00.000Z`) } : {}),
              ...(filter.date_to ? { lte: new Date(`${filter.date_to}T23:59:59.999Z`) } : {})
            }
          }
        : {}),
      ...(filter.search
        ? {
            OR: [
              { numero_interne: { contains: filter.search, mode: "insensitive" } },
              { numero_avoir_fournisseur: { contains: filter.search, mode: "insensitive" } },
              { fournisseur: { raison_sociale: { contains: filter.search, mode: "insensitive" } } },
              { fournisseur: { code: { contains: filter.search, mode: "insensitive" } } }
            ]
          }
        : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.supplierCreditNote.findMany({
        where,
        include: CN_INCLUDE,
        orderBy: [{ date_avoir: "desc" }, { created_at: "desc" }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit
      }),
      this.prisma.supplierCreditNote.count({ where })
    ]);

    return { items: rows.map(mapCreditNote), total };
  }

  async findById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<SupplierCreditNoteRecord | null> {
    const db = tx ?? this.prisma;
    const row = await db.supplierCreditNote.findFirst({
      where: { tenant_id: tenantId, id },
      include: CN_INCLUDE
    });
    return row ? mapCreditNote(row) : null;
  }

  async createDraft(
    tenantId: string,
    input: CreateSupplierCreditNoteRepoInput,
    tx?: StockTx
  ): Promise<SupplierCreditNoteRecord> {
    const db = tx ?? this.prisma;
    const created = await db.supplierCreditNote.create({
      data: {
        tenant_id: tenantId,
        numero_interne: input.numero_interne,
        has_legal_number: false,
        numero_avoir_fournisseur: input.numero_avoir_fournisseur,
        exercice_comptable: input.exercice_comptable,
        fournisseur_id: input.fournisseur_id,
        facture_origine_id: input.facture_origine_id,
        date_avoir: input.date_avoir,
        motif: input.motif,
        retour_stock: input.retour_stock,
        depot_id: input.depot_id,
        rembourser_timbre: input.rembourser_timbre,
        accounting_sign: -1,
        vat_suspension_applied: input.vat_suspension_applied,
        vat_suspension_cert_number: input.vat_suspension_cert_number,
        vat_suspension_po_ref: input.vat_suspension_po_ref,
        montant_brut_ht: input.montant_brut_ht,
        total_remise: input.total_remise,
        montant_ht: input.montant_ht,
        montant_fodec: input.montant_fodec,
        total_base_tva: input.total_base_tva,
        montant_tva: input.montant_tva,
        total_tva_suspendue: input.total_tva_suspendue,
        timbre_fiscal: input.timbre_fiscal,
        montant_ttc: input.montant_ttc,
        ventilation_tva_json: input.ventilation_tva_json,
        fournisseur_snapshot_json: input.fournisseur_snapshot_json,
        statut: "BROUILLON",
        created_by: input.created_by,
        updated_by: input.created_by,
        lignes: {
          create: input.lignes.map((l) => ({
            tenant_id: tenantId,
            facture_ligne_id: l.facture_ligne_id,
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            unite_code_snapshot: l.unite_code_snapshot,
            quantite: l.quantite,
            prix_unitaire_ht: l.prix_unitaire_ht,
            discount_type: l.discount_type,
            taux_remise_pct: l.taux_remise_pct,
            remise_fixe_tnd: l.remise_fixe_tnd,
            soumis_fodec: l.soumis_fodec,
            tva_id: l.tva_id,
            tva_code_snapshot: l.tva_code_snapshot,
            taux_tva_theorique: l.taux_tva_theorique,
            taux_tva_effectif: l.taux_tva_effectif,
            brut_ht: l.brut_ht,
            montant_remise: l.montant_remise,
            net_ht: l.net_ht,
            montant_fodec: l.montant_fodec,
            base_tva: l.base_tva,
            montant_tva: l.montant_tva,
            montant_ttc: l.montant_ttc
          }))
        }
      },
      include: CN_INCLUDE
    });
    return mapCreditNote(created);
  }

  async updateDraft(
    tenantId: string,
    id: string,
    input: UpdateSupplierCreditNoteRepoInput,
    tx?: StockTx
  ): Promise<SupplierCreditNoteRecord> {
    const run = async (db: StockTx): Promise<SupplierCreditNoteRecord> => {
      await db.supplierCreditNoteLine.deleteMany({
        where: { tenant_id: tenantId, avoir_id: id }
      });
      const updated = await db.supplierCreditNote.update({
        where: { id },
        data: {
          numero_avoir_fournisseur: input.numero_avoir_fournisseur,
          exercice_comptable: input.exercice_comptable,
          fournisseur_id: input.fournisseur_id,
          facture_origine_id: input.facture_origine_id,
          date_avoir: input.date_avoir,
          motif: input.motif,
          retour_stock: input.retour_stock,
          depot_id: input.depot_id,
          rembourser_timbre: input.rembourser_timbre,
          vat_suspension_applied: input.vat_suspension_applied,
          vat_suspension_cert_number: input.vat_suspension_cert_number,
          vat_suspension_po_ref: input.vat_suspension_po_ref,
          montant_brut_ht: input.montant_brut_ht,
          total_remise: input.total_remise,
          montant_ht: input.montant_ht,
          montant_fodec: input.montant_fodec,
          total_base_tva: input.total_base_tva,
          montant_tva: input.montant_tva,
          total_tva_suspendue: input.total_tva_suspendue,
          timbre_fiscal: input.timbre_fiscal,
          montant_ttc: input.montant_ttc,
          ventilation_tva_json: input.ventilation_tva_json,
          fournisseur_snapshot_json: input.fournisseur_snapshot_json,
          updated_by: input.updated_by,
          version_lock: { increment: 1 },
          lignes: {
            create: input.lignes.map((l) => ({
              tenant_id: tenantId,
              facture_ligne_id: l.facture_ligne_id,
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              unite_code_snapshot: l.unite_code_snapshot,
              quantite: l.quantite,
              prix_unitaire_ht: l.prix_unitaire_ht,
              discount_type: l.discount_type,
              taux_remise_pct: l.taux_remise_pct,
              remise_fixe_tnd: l.remise_fixe_tnd,
              soumis_fodec: l.soumis_fodec,
              tva_id: l.tva_id,
              tva_code_snapshot: l.tva_code_snapshot,
              taux_tva_theorique: l.taux_tva_theorique,
              taux_tva_effectif: l.taux_tva_effectif,
              brut_ht: l.brut_ht,
              montant_remise: l.montant_remise,
              net_ht: l.net_ht,
              montant_fodec: l.montant_fodec,
              base_tva: l.base_tva,
              montant_tva: l.montant_tva,
              montant_ttc: l.montant_ttc
            }))
          }
        },
        include: CN_INCLUDE
      });
      if (updated.tenant_id !== tenantId) {
        throw new Error("Cross-tenant supplier credit note update blocked");
      }
      return mapCreditNote(updated);
    };
    if (tx) return run(tx);
    return this.prisma.$transaction((innerTx) => run(innerTx));
  }

  async cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    tx?: StockTx
  ): Promise<SupplierCreditNoteRecord> {
    const db = tx ?? this.prisma;
    const updated = await db.supplierCreditNote.update({
      where: { id },
      data: {
        statut: "ANNULEE",
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: CN_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant supplier credit note cancel blocked");
    }
    return mapCreditNote(updated);
  }

  async allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string> {
    await tx.$executeRaw`
      INSERT INTO com_sequence_document (id, tenant_id, document_type, exercice, dernier_numero, updated_at)
      VALUES (${crypto.randomUUID()}::uuid, ${tenantId}::uuid, 'SUPPLIER_CREDIT_NOTE'::"SalesDocumentType", ${exercice}, 0, NOW())
      ON CONFLICT (tenant_id, document_type, exercice) DO NOTHING
    `;
    const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
      SELECT dernier_numero
      FROM com_sequence_document
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'SUPPLIER_CREDIT_NOTE'::"SalesDocumentType"
        AND exercice = ${exercice}
      FOR UPDATE
    `;
    const nextSeq = (seqRows[0]?.dernier_numero ?? 0) + 1;
    await tx.$executeRaw`
      UPDATE com_sequence_document
      SET dernier_numero = ${nextSeq}, updated_at = NOW()
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'SUPPLIER_CREDIT_NOTE'::"SalesDocumentType"
        AND exercice = ${exercice}
    `;
    return `AVF-${exercice}-${String(nextSeq).padStart(5, "0")}`;
  }

  async applyCreditNoteToInvoiceBalance(
    tx: StockTx,
    tenantId: string,
    invoiceId: string,
    creditNoteTtc: string,
    userId: string
  ): Promise<void> {
    const invoice = await tx.supplierInvoice.findFirst({
      where: { tenant_id: tenantId, id: invoiceId },
      select: { id: true, net_a_payer_ttc: true, reliquat_tnd: true, statut: true }
    });
    if (!invoice) return;

    const currentReliquat = parseScaled3(toFixed3(invoice.reliquat_tnd));
    const creditAmount = parseScaled3(creditNoteTtc);
    const nextReliquat = currentReliquat > creditAmount ? currentReliquat - creditAmount : 0n;
    const nextStatus: SupplierInvoiceStatus =
      nextReliquat === 0n
        ? "REGLEE"
        : nextReliquat < parseScaled3(toFixed3(invoice.net_a_payer_ttc))
          ? "PARTIELLEMENT_REGLEE"
          : invoice.statut;

    await tx.supplierInvoice.update({
      where: { id: invoice.id },
      data: {
        reliquat_tnd: formatScaled3(nextReliquat),
        statut: nextStatus,
        updated_by: userId,
        version_lock: { increment: 1 }
      }
    });
  }

  async markValidated(
    tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_interne: string;
      stock_mouvement_genere: boolean;
      validated_by: string;
      validated_at: Date;
    }
  ): Promise<SupplierCreditNoteRecord> {
    const updated = await tx.supplierCreditNote.update({
      where: { id },
      data: {
        numero_interne: params.numero_interne,
        has_legal_number: true,
        statut: "VALIDEE",
        stock_mouvement_genere: params.stock_mouvement_genere,
        validated_by: params.validated_by,
        validated_at: params.validated_at,
        updated_by: params.validated_by,
        version_lock: { increment: 1 }
      },
      include: CN_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant supplier credit note validate blocked");
    }
    return mapCreditNote(updated);
  }
}
