import crypto from "node:crypto";
import type {
  GoodsReceiptStatus,
  LineDiscountType,
  Prisma,
  PrismaClient,
  PurchaseOrderStatus,
  SupplierInvoiceStatus,
  SupplierVatRegime
} from "../../generated/prisma/index.js";
import {
  createEmptyLinkedDocuments,
  deduplicateDocumentLinks,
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

export interface BrLineForInvoicing {
  id: string;
  bon_reception_id: string;
  numero_br: string;
  br_statut: GoodsReceiptStatus;
  fournisseur_id: string;
  commande_id: string | null;
  commande_ligne_id: string | null;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_recue: string;
  qte_facturee: string;
  prix_unitaire_ht: string;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
}

export interface SupplierInvoiceLineRecord {
  id: string;
  facture_id: string;
  commande_ligne_id: string | null;
  br_ligne_id: string | null;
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
  cout_unitaire_net_ht_tnd: string;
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

export interface SupplierInvoiceRecord {
  id: string;
  tenant_id: string;
  numero_interne: string;
  has_legal_number: boolean;
  numero_facture_fournisseur: string;
  exercice_comptable: number;
  commande_id: string | null;
  commande: {
    id: string;
    numero_commande: string;
    statut: PurchaseOrderStatus;
  } | null;
  fournisseur_id: string;
  fournisseur: {
    id: string;
    code: string;
    raison_sociale: string;
    regime_tva: SupplierVatRegime;
  };
  depot_id: string | null;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  } | null;
  date_facture: string;
  date_echeance: string;
  statut: SupplierInvoiceStatus;
  stock_mouvement_genere: boolean;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  reliquat_tnd: string;
  devise: string;
  ventilation_tva_json: unknown;
  fournisseur_snapshot_json: unknown;
  notes: string | null;
  validated_by: string | null;
  validated_at: Date | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  lignes: SupplierInvoiceLineRecord[];
  documentsLies: LinkedDocumentsGroup;
}

export interface ListSupplierInvoicesFilter {
  fournisseur_id?: string;
  statut?: SupplierInvoiceStatus;
  date_from?: string;
  date_to?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateSupplierInvoiceLineRepoInput {
  commande_ligne_id: string | null;
  br_ligne_id: string | null;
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
  cout_unitaire_net_ht_tnd: string;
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

export interface CreateSupplierInvoiceRepoInput {
  numero_interne: string;
  numero_facture_fournisseur: string;
  exercice_comptable: number;
  commande_id: string | null;
  fournisseur_id: string;
  depot_id: string | null;
  date_facture: Date;
  date_echeance: Date;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  timbre_fiscal_applique: boolean;
  timbre_fiscal: string;
  montant_brut_ht: string;
  total_remise: string;
  montant_ht: string;
  montant_fodec: string;
  total_base_tva: string;
  montant_tva: string;
  total_tva_suspendue: string;
  montant_ttc: string;
  net_a_payer_ttc: string;
  devise: string;
  ventilation_tva_json: Prisma.InputJsonValue;
  fournisseur_snapshot_json: Prisma.InputJsonValue;
  notes: string | null;
  created_by: string;
  receiptIds: string[];
  lignes: CreateSupplierInvoiceLineRepoInput[];
}

export interface UpdateSupplierInvoiceRepoInput
  extends Omit<CreateSupplierInvoiceRepoInput, "numero_interne" | "created_by"> {
  updated_by: string;
}

export interface SupplierInvoicesRepository {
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
  findDefaultWarehouse(tenantId: string, tx?: StockTx): Promise<PurchasingWarehouseInfo | null>;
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
  findBrLinesByIds(
    tenantId: string,
    ids: string[],
    tx?: StockTx
  ): Promise<BrLineForInvoicing[]>;
  existsActiveSupplierInvoiceNumber(
    tenantId: string,
    supplierId: string,
    numeroFactureFournisseur: string,
    excludeInvoiceId?: string,
    tx?: StockTx
  ): Promise<boolean>;
  findAll(
    tenantId: string,
    filter: ListSupplierInvoicesFilter
  ): Promise<{ items: SupplierInvoiceRecord[]; total: number }>;
  findById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<SupplierInvoiceRecord | null>;
  createDraft(
    tenantId: string,
    input: CreateSupplierInvoiceRepoInput,
    tx?: StockTx
  ): Promise<SupplierInvoiceRecord>;
  updateDraft(
    tenantId: string,
    id: string,
    input: UpdateSupplierInvoiceRepoInput,
    tx?: StockTx
  ): Promise<SupplierInvoiceRecord>;
  cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    tx?: StockTx
  ): Promise<SupplierInvoiceRecord>;
  allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string>;
  incrementInvoicedQuantitiesAndSyncReceipts(
    tx: StockTx,
    tenantId: string,
    brIncrements: ReadonlyArray<{ brLigneId: string; quantite: string }>,
    poIncrements: ReadonlyArray<{ commandeLigneId: string; quantite: string }>,
    userId: string
  ): Promise<void>;
  markValidated(
    tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_interne: string;
      depot_id: string | null;
      stock_mouvement_genere: boolean;
      reliquat_tnd: string;
      validated_by: string;
      validated_at: Date;
    }
  ): Promise<SupplierInvoiceRecord>;
}

const INV_INCLUDE = {
  commande: {
    select: { id: true, numero_commande: true, statut: true }
  },
  fournisseur: {
    select: { id: true, code: true, raison_sociale: true, regime_tva: true }
  },
  depot: {
    select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
  },
  lignes: {
    orderBy: { ordre: "asc" as const }
  },
  receipt_links: {
    include: {
      bon_reception: {
        select: {
          id: true,
          numero_br: true,
          date_reception: true,
          statut: true,
          total_ttc: true,
          commande: {
            select: {
              id: true,
              numero_commande: true,
              date_commande: true,
              statut: true,
              total_ttc: true
            }
          }
        }
      }
    }
  },
  credit_notes: {
    select: {
      id: true,
      numero_interne: true,
      numero_avoir_fournisseur: true,
      date_avoir: true,
      statut: true,
      montant_ttc: true
    },
    orderBy: { date_avoir: "desc" as const }
  }
} as const;

type PrismaSupplierInvoiceRow = Prisma.SupplierInvoiceGetPayload<{
  include: typeof INV_INCLUDE;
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

function mapSupplierInvoice(row: PrismaSupplierInvoiceRow): SupplierInvoiceRecord {
  const docs = createEmptyLinkedDocuments();
  docs.tiers.push({
    docType: "SUPPLIER",
    id: row.fournisseur.id,
    numero: row.fournisseur.raison_sociale,
    extra: { codeTiers: row.fournisseur.code }
  });
  if (row.commande) {
    docs.amont.push({
      docType: "PURCHASE_ORDER",
      id: row.commande.id,
      numero: row.commande.numero_commande,
      statut: row.commande.statut
    });
  }
  for (const link of row.receipt_links) {
    const br = link.bon_reception;
    if (br.commande) {
      docs.amont.push({
        docType: "PURCHASE_ORDER",
        id: br.commande.id,
        numero: br.commande.numero_commande,
        date: formatIsoDateOnly(br.commande.date_commande),
        statut: br.commande.statut,
        montantTnd: toFixed3(br.commande.total_ttc)
      });
    }
    docs.amont.push({
      docType: "GOODS_RECEIPT",
      id: br.id,
      numero: br.numero_br,
      date: formatIsoDateOnly(br.date_reception),
      statut: br.statut,
      montantTnd: toFixed3(br.total_ttc)
    });
  }
  for (const cn of row.credit_notes) {
    docs.aval.push({
      docType: "SUPPLIER_CREDIT_NOTE",
      id: cn.id,
      numero: cn.numero_interne,
      date: formatIsoDateOnly(cn.date_avoir),
      statut: cn.statut,
      montantTnd: toFixed3(cn.montant_ttc),
      relationStatut: cn.statut === "ANNULEE" ? "ANNULE" : null,
      ...(cn.numero_avoir_fournisseur
        ? { extra: { numeroPiece: cn.numero_avoir_fournisseur } }
        : {})
    });
  }
  docs.amont = deduplicateDocumentLinks(docs.amont);
  docs.aval = deduplicateDocumentLinks(docs.aval);

  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_interne: row.numero_interne,
    has_legal_number: row.has_legal_number,
    numero_facture_fournisseur: row.numero_facture_fournisseur,
    exercice_comptable: row.exercice_comptable,
    commande_id: row.commande_id,
    commande: row.commande,
    fournisseur_id: row.fournisseur_id,
    fournisseur: row.fournisseur,
    depot_id: row.depot_id,
    depot: row.depot,
    date_facture: formatIsoDateOnlyStrict(row.date_facture),
    date_echeance: formatIsoDateOnlyStrict(row.date_echeance),
    statut: row.statut,
    stock_mouvement_genere: row.stock_mouvement_genere,
    vat_suspension_applied: row.vat_suspension_applied,
    vat_suspension_cert_number: row.vat_suspension_cert_number,
    vat_suspension_po_ref: row.vat_suspension_po_ref,
    timbre_fiscal_applique: row.timbre_fiscal_applique,
    timbre_fiscal: toFixed3(row.timbre_fiscal),
    montant_brut_ht: toFixed3(row.montant_brut_ht),
    total_remise: toFixed3(row.total_remise),
    montant_ht: toFixed3(row.montant_ht),
    montant_fodec: toFixed3(row.montant_fodec),
    total_base_tva: toFixed3(row.total_base_tva),
    montant_tva: toFixed3(row.montant_tva),
    total_tva_suspendue: toFixed3(row.total_tva_suspendue),
    montant_ttc: toFixed3(row.montant_ttc),
    net_a_payer_ttc: toFixed3(row.net_a_payer_ttc),
    reliquat_tnd: toFixed3(row.reliquat_tnd),
    devise: row.devise,
    ventilation_tva_json: row.ventilation_tva_json,
    fournisseur_snapshot_json: row.fournisseur_snapshot_json,
    notes: row.notes,
    validated_by: row.validated_by,
    validated_at: row.validated_at,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    lignes: row.lignes.map((l) => ({
      id: l.id,
      facture_id: l.facture_id,
      commande_ligne_id: l.commande_ligne_id,
      br_ligne_id: l.br_ligne_id,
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
      cout_unitaire_net_ht_tnd: toFixed3(l.cout_unitaire_net_ht_tnd),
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

export class PrismaSupplierInvoicesRepository implements SupplierInvoicesRepository {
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

  async findDefaultWarehouse(
    tenantId: string,
    tx?: StockTx
  ): Promise<PurchasingWarehouseInfo | null> {
    const db = tx ?? this.prisma;
    return db.warehouse.findFirst({
      where: { tenant_id: tenantId, est_defaut: true, statut: "ACTIF" },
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

  async findBrLinesByIds(
    tenantId: string,
    ids: string[],
    tx?: StockTx
  ): Promise<BrLineForInvoicing[]> {
    if (ids.length === 0) return [];
    const db = tx ?? this.prisma;
    const rows = await db.goodsReceiptLine.findMany({
      where: { tenant_id: tenantId, id: { in: ids } },
      include: {
        bon_reception: {
          select: {
            id: true,
            numero_br: true,
            statut: true,
            fournisseur_id: true,
            commande_id: true
          }
        }
      }
    });
    return rows.map((r) => ({
      id: r.id,
      bon_reception_id: r.bon_reception_id,
      numero_br: r.bon_reception.numero_br,
      br_statut: r.bon_reception.statut,
      fournisseur_id: r.bon_reception.fournisseur_id,
      commande_id: r.bon_reception.commande_id,
      commande_ligne_id: r.commande_ligne_id,
      article_id: r.article_id,
      code_article_snapshot: r.code_article_snapshot,
      designation_snapshot_fr: r.designation_snapshot_fr,
      designation_snapshot_ar: r.designation_snapshot_ar,
      unite_code_snapshot: r.unite_code_snapshot,
      qte_recue: toFixed3(r.qte_recue),
      qte_facturee: toFixed3(r.qte_facturee),
      prix_unitaire_ht: toFixed3(r.prix_unitaire_ht),
      discount_type: r.discount_type,
      taux_remise_pct: toFixed2(r.taux_remise_pct),
      remise_fixe_tnd: toFixed3(r.remise_fixe_tnd),
      soumis_fodec: r.soumis_fodec,
      tva_id: r.tva_id
    }));
  }

  async existsActiveSupplierInvoiceNumber(
    tenantId: string,
    supplierId: string,
    numeroFactureFournisseur: string,
    excludeInvoiceId?: string,
    tx?: StockTx
  ): Promise<boolean> {
    const db = tx ?? this.prisma;
    const count = await db.supplierInvoice.count({
      where: {
        tenant_id: tenantId,
        fournisseur_id: supplierId,
        numero_facture_fournisseur: numeroFactureFournisseur,
        statut: { not: "ANNULEE" },
        ...(excludeInvoiceId ? { id: { not: excludeInvoiceId } } : {})
      }
    });
    return count > 0;
  }

  async findAll(
    tenantId: string,
    filter: ListSupplierInvoicesFilter
  ): Promise<{ items: SupplierInvoiceRecord[]; total: number }> {
    const where: Prisma.SupplierInvoiceWhereInput = {
      tenant_id: tenantId,
      ...(filter.fournisseur_id ? { fournisseur_id: filter.fournisseur_id } : {}),
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.date_from || filter.date_to
        ? {
            date_facture: {
              ...(filter.date_from ? { gte: new Date(`${filter.date_from}T00:00:00.000Z`) } : {}),
              ...(filter.date_to ? { lte: new Date(`${filter.date_to}T23:59:59.999Z`) } : {})
            }
          }
        : {}),
      ...(filter.search
        ? {
            OR: [
              { numero_interne: { contains: filter.search, mode: "insensitive" } },
              { numero_facture_fournisseur: { contains: filter.search, mode: "insensitive" } },
              { fournisseur: { raison_sociale: { contains: filter.search, mode: "insensitive" } } },
              { fournisseur: { code: { contains: filter.search, mode: "insensitive" } } }
            ]
          }
        : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.supplierInvoice.findMany({
        where,
        include: INV_INCLUDE,
        orderBy: [{ date_facture: "desc" }, { created_at: "desc" }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit
      }),
      this.prisma.supplierInvoice.count({ where })
    ]);

    return { items: rows.map(mapSupplierInvoice), total };
  }

  async findById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<SupplierInvoiceRecord | null> {
    const db = tx ?? this.prisma;
    const row = await db.supplierInvoice.findFirst({
      where: { tenant_id: tenantId, id },
      include: INV_INCLUDE
    });
    return row ? mapSupplierInvoice(row) : null;
  }

  async createDraft(
    tenantId: string,
    input: CreateSupplierInvoiceRepoInput,
    tx?: StockTx
  ): Promise<SupplierInvoiceRecord> {
    const db = tx ?? this.prisma;
    const created = await db.supplierInvoice.create({
      data: {
        tenant_id: tenantId,
        numero_interne: input.numero_interne,
        has_legal_number: false,
        numero_facture_fournisseur: input.numero_facture_fournisseur,
        exercice_comptable: input.exercice_comptable,
        commande_id: input.commande_id,
        fournisseur_id: input.fournisseur_id,
        depot_id: input.depot_id,
        date_facture: input.date_facture,
        date_echeance: input.date_echeance,
        statut: "BROUILLON",
        vat_suspension_applied: input.vat_suspension_applied,
        vat_suspension_cert_number: input.vat_suspension_cert_number,
        vat_suspension_po_ref: input.vat_suspension_po_ref,
        timbre_fiscal_applique: input.timbre_fiscal_applique,
        timbre_fiscal: input.timbre_fiscal,
        montant_brut_ht: input.montant_brut_ht,
        total_remise: input.total_remise,
        montant_ht: input.montant_ht,
        montant_fodec: input.montant_fodec,
        total_base_tva: input.total_base_tva,
        montant_tva: input.montant_tva,
        total_tva_suspendue: input.total_tva_suspendue,
        montant_ttc: input.montant_ttc,
        net_a_payer_ttc: input.net_a_payer_ttc,
        reliquat_tnd: "0.000",
        devise: input.devise,
        ventilation_tva_json: input.ventilation_tva_json,
        fournisseur_snapshot_json: input.fournisseur_snapshot_json,
        notes: input.notes,
        created_by: input.created_by,
        updated_by: input.created_by,
        receipt_links: {
          create: input.receiptIds.map((brId) => ({
            tenant_id: tenantId,
            bon_reception_id: brId
          }))
        },
        lignes: {
          create: input.lignes.map((l) => ({
            tenant_id: tenantId,
            commande_ligne_id: l.commande_ligne_id,
            br_ligne_id: l.br_ligne_id,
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
            cout_unitaire_net_ht_tnd: l.cout_unitaire_net_ht_tnd,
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
      include: INV_INCLUDE
    });
    return mapSupplierInvoice(created);
  }

  async updateDraft(
    tenantId: string,
    id: string,
    input: UpdateSupplierInvoiceRepoInput,
    tx?: StockTx
  ): Promise<SupplierInvoiceRecord> {
    const run = async (db: StockTx): Promise<SupplierInvoiceRecord> => {
      await db.supplierInvoiceLine.deleteMany({
        where: { tenant_id: tenantId, facture_id: id }
      });
      await db.supplierInvoiceReceiptLink.deleteMany({
        where: { tenant_id: tenantId, facture_id: id }
      });
      const updated = await db.supplierInvoice.update({
        where: { id },
        data: {
          numero_facture_fournisseur: input.numero_facture_fournisseur,
          exercice_comptable: input.exercice_comptable,
          commande_id: input.commande_id,
          fournisseur_id: input.fournisseur_id,
          depot_id: input.depot_id,
          date_facture: input.date_facture,
          date_echeance: input.date_echeance,
          vat_suspension_applied: input.vat_suspension_applied,
          vat_suspension_cert_number: input.vat_suspension_cert_number,
          vat_suspension_po_ref: input.vat_suspension_po_ref,
          timbre_fiscal_applique: input.timbre_fiscal_applique,
          timbre_fiscal: input.timbre_fiscal,
          montant_brut_ht: input.montant_brut_ht,
          total_remise: input.total_remise,
          montant_ht: input.montant_ht,
          montant_fodec: input.montant_fodec,
          total_base_tva: input.total_base_tva,
          montant_tva: input.montant_tva,
          total_tva_suspendue: input.total_tva_suspendue,
          montant_ttc: input.montant_ttc,
          net_a_payer_ttc: input.net_a_payer_ttc,
          devise: input.devise,
          ventilation_tva_json: input.ventilation_tva_json,
          fournisseur_snapshot_json: input.fournisseur_snapshot_json,
          notes: input.notes,
          updated_by: input.updated_by,
          version_lock: { increment: 1 },
          receipt_links: {
            create: input.receiptIds.map((brId) => ({
              tenant_id: tenantId,
              bon_reception_id: brId
            }))
          },
          lignes: {
            create: input.lignes.map((l) => ({
              tenant_id: tenantId,
              commande_ligne_id: l.commande_ligne_id,
              br_ligne_id: l.br_ligne_id,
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
              cout_unitaire_net_ht_tnd: l.cout_unitaire_net_ht_tnd,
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
        include: INV_INCLUDE
      });
      if (updated.tenant_id !== tenantId) {
        throw new Error("Cross-tenant supplier invoice update blocked");
      }
      return mapSupplierInvoice(updated);
    };
    if (tx) return run(tx);
    return this.prisma.$transaction((innerTx) => run(innerTx));
  }

  async cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    tx?: StockTx
  ): Promise<SupplierInvoiceRecord> {
    const db = tx ?? this.prisma;
    const updated = await db.supplierInvoice.update({
      where: { id },
      data: {
        statut: "ANNULEE",
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: INV_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant supplier invoice cancel blocked");
    }
    return mapSupplierInvoice(updated);
  }

  async allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string> {
    await tx.$executeRaw`
      INSERT INTO com_sequence_document (id, tenant_id, document_type, exercice, dernier_numero, updated_at)
      VALUES (${crypto.randomUUID()}::uuid, ${tenantId}::uuid, 'SUPPLIER_INVOICE'::"SalesDocumentType", ${exercice}, 0, NOW())
      ON CONFLICT (tenant_id, document_type, exercice) DO NOTHING
    `;
    const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
      SELECT dernier_numero
      FROM com_sequence_document
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'SUPPLIER_INVOICE'::"SalesDocumentType"
        AND exercice = ${exercice}
      FOR UPDATE
    `;
    const nextSeq = (seqRows[0]?.dernier_numero ?? 0) + 1;
    await tx.$executeRaw`
      UPDATE com_sequence_document
      SET dernier_numero = ${nextSeq}, updated_at = NOW()
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'SUPPLIER_INVOICE'::"SalesDocumentType"
        AND exercice = ${exercice}
    `;
    return `FA-${exercice}-${String(nextSeq).padStart(5, "0")}`;
  }

  async incrementInvoicedQuantitiesAndSyncReceipts(
    tx: StockTx,
    tenantId: string,
    brIncrements: ReadonlyArray<{ brLigneId: string; quantite: string }>,
    poIncrements: ReadonlyArray<{ commandeLigneId: string; quantite: string }>,
    userId: string
  ): Promise<void> {
    if (brIncrements.length > 0) {
      const brLineIds = Array.from(new Set(brIncrements.map((x) => x.brLigneId)));
      const brLines = await tx.goodsReceiptLine.findMany({
        where: { tenant_id: tenantId, id: { in: brLineIds } },
        select: { id: true, bon_reception_id: true, qte_facturee: true }
      });
      const incByBrLine = new Map<string, bigint>();
      for (const item of brIncrements) {
        incByBrLine.set(
          item.brLigneId,
          (incByBrLine.get(item.brLigneId) ?? 0n) + parseScaled3(item.quantite)
        );
      }

      const affectedBrIds = new Set<string>();
      for (const brLine of brLines) {
        const add = incByBrLine.get(brLine.id) ?? 0n;
        if (add > 0n) {
          const next = parseScaled3(toFixed3(brLine.qte_facturee)) + add;
          await tx.goodsReceiptLine.update({
            where: { id: brLine.id },
            data: { qte_facturee: formatScaled3(next) }
          });
          affectedBrIds.add(brLine.bon_reception_id);
        }
      }

      for (const brId of affectedBrIds) {
        const allLines = await tx.goodsReceiptLine.findMany({
          where: { tenant_id: tenantId, bon_reception_id: brId },
          select: { qte_recue: true, qte_facturee: true }
        });
        let allInvoiced = true;
        let anyInvoiced = false;
        for (const l of allLines) {
          const rec = parseScaled3(toFixed3(l.qte_recue));
          const inv = parseScaled3(toFixed3(l.qte_facturee));
          if (inv > 0n) anyInvoiced = true;
          if (inv < rec) allInvoiced = false;
        }
        const nextStatus: GoodsReceiptStatus = allInvoiced
          ? "FACTURE"
          : anyInvoiced
            ? "FACTURE_PARTIELLEMENT"
            : "VALIDE";
        await tx.goodsReceipt.update({
          where: { id: brId },
          data: {
            statut: nextStatus,
            updated_by: userId,
            version_lock: { increment: 1 }
          }
        });
      }
    }

    if (poIncrements.length > 0) {
      const poLineIds = Array.from(new Set(poIncrements.map((x) => x.commandeLigneId)));
      const poLines = await tx.purchaseOrderLine.findMany({
        where: { tenant_id: tenantId, id: { in: poLineIds } },
        select: { id: true, qte_facturee: true }
      });
      const incByPoLine = new Map<string, bigint>();
      for (const item of poIncrements) {
        incByPoLine.set(
          item.commandeLigneId,
          (incByPoLine.get(item.commandeLigneId) ?? 0n) + parseScaled3(item.quantite)
        );
      }
      for (const poLine of poLines) {
        const add = incByPoLine.get(poLine.id) ?? 0n;
        if (add > 0n) {
          const next = parseScaled3(toFixed3(poLine.qte_facturee)) + add;
          await tx.purchaseOrderLine.update({
            where: { id: poLine.id },
            data: { qte_facturee: formatScaled3(next) }
          });
        }
      }
    }
  }

  async markValidated(
    tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_interne: string;
      depot_id: string | null;
      stock_mouvement_genere: boolean;
      reliquat_tnd: string;
      validated_by: string;
      validated_at: Date;
    }
  ): Promise<SupplierInvoiceRecord> {
    const updated = await tx.supplierInvoice.update({
      where: { id },
      data: {
        numero_interne: params.numero_interne,
        has_legal_number: true,
        depot_id: params.depot_id,
        statut: "VALIDEE",
        stock_mouvement_genere: params.stock_mouvement_genere,
        reliquat_tnd: params.reliquat_tnd,
        validated_by: params.validated_by,
        validated_at: params.validated_at,
        updated_by: params.validated_by,
        version_lock: { increment: 1 }
      },
      include: INV_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant supplier invoice validate blocked");
    }
    return mapSupplierInvoice(updated);
  }
}
