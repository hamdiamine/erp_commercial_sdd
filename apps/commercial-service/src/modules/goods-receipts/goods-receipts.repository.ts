import crypto from "node:crypto";
import type {
  GoodsReceiptStatus,
  LineDiscountType,
  Prisma,
  PrismaClient,
  PurchaseOrderStatus,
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

export interface PoForReceiptLine {
  id: string;
  commande_id: string;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_commandee: string;
  qte_recue: string;
  prix_unitaire_ht: string;
  discount_type: LineDiscountType;
  taux_remise_pct: string;
  remise_fixe_tnd: string;
  soumis_fodec: boolean;
  tva_id: string;
}

export interface PoForReceiptRecord {
  id: string;
  numero_commande: string;
  fournisseur_id: string;
  depot_id: string | null;
  statut: PurchaseOrderStatus;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  lignes: PoForReceiptLine[];
}

export interface GoodsReceiptLineRecord {
  id: string;
  bon_reception_id: string;
  commande_ligne_id: string | null;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_recue: string;
  qte_facturee: string;
  qte_restante_a_facturer: string;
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

export interface GoodsReceiptRecord {
  id: string;
  tenant_id: string;
  numero_br: string;
  has_legal_number: boolean;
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
  depot_id: string;
  depot: {
    id: string;
    code: string;
    libelle_fr: string;
    libelle_ar: string | null;
  };
  date_reception: string;
  reference_bl_fournisseur: string | null;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  statut: GoodsReceiptStatus;
  stock_mouvement_genere: boolean;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown_json: unknown;
  fournisseur_snapshot_json: unknown;
  notes: string | null;
  validated_by: string | null;
  validated_at: Date | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  lignes: GoodsReceiptLineRecord[];
  documentsLies: LinkedDocumentsGroup;
}

export interface ListGoodsReceiptsFilter {
  fournisseur_id?: string;
  commande_id?: string;
  depot_id?: string;
  statut?: GoodsReceiptStatus;
  date_from?: string;
  date_to?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface CreateGoodsReceiptLineRepoInput {
  commande_ligne_id: string | null;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_recue: string;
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

export interface CreateGoodsReceiptRepoInput {
  numero_br: string;
  exercice_comptable: number;
  commande_id: string | null;
  fournisseur_id: string;
  depot_id: string;
  date_reception: Date;
  reference_bl_fournisseur: string | null;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown_json: Prisma.InputJsonValue;
  fournisseur_snapshot_json: Prisma.InputJsonValue;
  notes: string | null;
  created_by: string;
  lignes: CreateGoodsReceiptLineRepoInput[];
}

export interface UpdateGoodsReceiptRepoInput {
  exercice_comptable: number;
  commande_id: string | null;
  fournisseur_id: string;
  depot_id: string;
  date_reception: Date;
  reference_bl_fournisseur: string | null;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  total_brut_ht: string;
  total_remise: string;
  total_net_ht: string;
  total_fodec: string;
  total_base_tva: string;
  total_tva: string;
  total_tva_suspendue: string;
  total_ttc: string;
  vat_breakdown_json: Prisma.InputJsonValue;
  fournisseur_snapshot_json: Prisma.InputJsonValue;
  notes: string | null;
  updated_by: string;
  lignes: CreateGoodsReceiptLineRepoInput[];
}

export interface GoodsReceiptsRepository {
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
  findPurchaseOrderForReceipt(
    tenantId: string,
    orderId: string,
    tx?: StockTx
  ): Promise<PoForReceiptRecord | null>;
  findAll(
    tenantId: string,
    filter: ListGoodsReceiptsFilter
  ): Promise<{ items: GoodsReceiptRecord[]; total: number }>;
  findById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<GoodsReceiptRecord | null>;
  createDraft(
    tenantId: string,
    input: CreateGoodsReceiptRepoInput,
    tx?: StockTx
  ): Promise<GoodsReceiptRecord>;
  updateDraft(
    tenantId: string,
    id: string,
    input: UpdateGoodsReceiptRepoInput,
    tx?: StockTx
  ): Promise<GoodsReceiptRecord>;
  cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    tx?: StockTx
  ): Promise<GoodsReceiptRecord>;
  allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string>;
  incrementPoReceivedQuantitiesAndSyncStatus(
    tx: StockTx,
    tenantId: string,
    orderId: string,
    increments: ReadonlyArray<{ commandeLigneId: string; qteRecue: string }>,
    userId: string
  ): Promise<void>;
  markValidated(
    tx: StockTx,
    tenantId: string,
    id: string,
    params: {
      numero_br: string;
      stock_mouvement_genere: boolean;
      validated_by: string;
      validated_at: Date;
    }
  ): Promise<GoodsReceiptRecord>;
}

const BR_INCLUDE = {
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
  invoice_links: {
    include: {
      facture: {
        select: {
          id: true,
          numero_interne: true,
          numero_facture_fournisseur: true,
          date_facture: true,
          statut: true,
          net_a_payer_ttc: true
        }
      }
    }
  }
} as const;

type PrismaGoodsReceiptRow = Prisma.GoodsReceiptGetPayload<{
  include: typeof BR_INCLUDE;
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

function mapGoodsReceipt(row: PrismaGoodsReceiptRow): GoodsReceiptRecord {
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
  for (const link of row.invoice_links) {
    const inv = link.facture;
    docs.aval.push({
      docType: "SUPPLIER_INVOICE",
      id: inv.id,
      numero: inv.numero_interne,
      date: formatIsoDateOnly(inv.date_facture),
      statut: inv.statut,
      montantTnd: toFixed3(inv.net_a_payer_ttc),
      relationStatut: inv.statut === "ANNULEE" ? "ANNULE" : null,
      extra: { numeroPiece: inv.numero_facture_fournisseur }
    });
  }
  docs.aval = deduplicateDocumentLinks(docs.aval);

  return {
    id: row.id,
    tenant_id: row.tenant_id,
    numero_br: row.numero_br,
    has_legal_number: row.has_legal_number,
    exercice_comptable: row.exercice_comptable,
    commande_id: row.commande_id,
    commande: row.commande,
    fournisseur_id: row.fournisseur_id,
    fournisseur: row.fournisseur,
    depot_id: row.depot_id,
    depot: row.depot,
    date_reception: formatIsoDateOnlyStrict(row.date_reception),
    reference_bl_fournisseur: row.reference_bl_fournisseur,
    vat_suspension_applied: row.vat_suspension_applied,
    vat_suspension_cert_number: row.vat_suspension_cert_number,
    vat_suspension_po_ref: row.vat_suspension_po_ref,
    statut: row.statut,
    stock_mouvement_genere: row.stock_mouvement_genere,
    total_brut_ht: toFixed3(row.total_brut_ht),
    total_remise: toFixed3(row.total_remise),
    total_net_ht: toFixed3(row.total_net_ht),
    total_fodec: toFixed3(row.total_fodec),
    total_base_tva: toFixed3(row.total_base_tva),
    total_tva: toFixed3(row.total_tva),
    total_tva_suspendue: toFixed3(row.total_tva_suspendue),
    total_ttc: toFixed3(row.total_ttc),
    vat_breakdown_json: row.vat_breakdown_json,
    fournisseur_snapshot_json: row.fournisseur_snapshot_json,
    notes: row.notes,
    validated_by: row.validated_by,
    validated_at: row.validated_at,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    lignes: row.lignes.map((l) => {
      const recScaled = parseScaled3(toFixed3(l.qte_recue));
      const invScaled = parseScaled3(toFixed3(l.qte_facturee));
      const remScaled = recScaled > invScaled ? recScaled - invScaled : 0n;
      return {
        id: l.id,
        bon_reception_id: l.bon_reception_id,
        commande_ligne_id: l.commande_ligne_id,
        ordre: l.ordre,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_recue: formatScaled3(recScaled),
        qte_facturee: formatScaled3(invScaled),
        qte_restante_a_facturer: formatScaled3(remScaled),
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
      };
    }),
    documentsLies: docs
  };
}

export class PrismaGoodsReceiptsRepository implements GoodsReceiptsRepository {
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

  async findPurchaseOrderForReceipt(
    tenantId: string,
    orderId: string,
    tx?: StockTx
  ): Promise<PoForReceiptRecord | null> {
    const db = tx ?? this.prisma;
    const row = await db.purchaseOrder.findFirst({
      where: { tenant_id: tenantId, id: orderId },
      include: { lignes: { orderBy: { ordre: "asc" } } }
    });
    if (!row) return null;
    return {
      id: row.id,
      numero_commande: row.numero_commande,
      fournisseur_id: row.fournisseur_id,
      depot_id: row.depot_id,
      statut: row.statut,
      vat_suspension_applied: row.vat_suspension_applied,
      vat_suspension_cert_number: row.vat_suspension_cert_number,
      vat_suspension_po_ref: row.vat_suspension_po_ref,
      lignes: row.lignes.map((l) => ({
        id: l.id,
        commande_id: l.commande_id,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_commandee: toFixed3(l.qte_commandee),
        qte_recue: toFixed3(l.qte_recue),
        prix_unitaire_ht: toFixed3(l.prix_unitaire_ht),
        discount_type: l.discount_type,
        taux_remise_pct: toFixed2(l.taux_remise_pct),
        remise_fixe_tnd: toFixed3(l.remise_fixe_tnd),
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }))
    };
  }

  async findAll(
    tenantId: string,
    filter: ListGoodsReceiptsFilter
  ): Promise<{ items: GoodsReceiptRecord[]; total: number }> {
    const where: Prisma.GoodsReceiptWhereInput = {
      tenant_id: tenantId,
      ...(filter.fournisseur_id ? { fournisseur_id: filter.fournisseur_id } : {}),
      ...(filter.commande_id ? { commande_id: filter.commande_id } : {}),
      ...(filter.depot_id ? { depot_id: filter.depot_id } : {}),
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.date_from || filter.date_to
        ? {
            date_reception: {
              ...(filter.date_from ? { gte: new Date(`${filter.date_from}T00:00:00.000Z`) } : {}),
              ...(filter.date_to ? { lte: new Date(`${filter.date_to}T23:59:59.999Z`) } : {})
            }
          }
        : {}),
      ...(filter.search
        ? {
            OR: [
              { numero_br: { contains: filter.search, mode: "insensitive" } },
              { reference_bl_fournisseur: { contains: filter.search, mode: "insensitive" } },
              { fournisseur: { raison_sociale: { contains: filter.search, mode: "insensitive" } } },
              { fournisseur: { code: { contains: filter.search, mode: "insensitive" } } }
            ]
          }
        : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.goodsReceipt.findMany({
        where,
        include: BR_INCLUDE,
        orderBy: [{ date_reception: "desc" }, { created_at: "desc" }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit
      }),
      this.prisma.goodsReceipt.count({ where })
    ]);

    return { items: rows.map(mapGoodsReceipt), total };
  }

  async findById(
    tenantId: string,
    id: string,
    tx?: StockTx
  ): Promise<GoodsReceiptRecord | null> {
    const db = tx ?? this.prisma;
    const row = await db.goodsReceipt.findFirst({
      where: { tenant_id: tenantId, id },
      include: BR_INCLUDE
    });
    return row ? mapGoodsReceipt(row) : null;
  }

  async createDraft(
    tenantId: string,
    input: CreateGoodsReceiptRepoInput,
    tx?: StockTx
  ): Promise<GoodsReceiptRecord> {
    const db = tx ?? this.prisma;
    const created = await db.goodsReceipt.create({
      data: {
        tenant_id: tenantId,
        numero_br: input.numero_br,
        has_legal_number: false,
        exercice_comptable: input.exercice_comptable,
        commande_id: input.commande_id,
        fournisseur_id: input.fournisseur_id,
        depot_id: input.depot_id,
        date_reception: input.date_reception,
        reference_bl_fournisseur: input.reference_bl_fournisseur,
        vat_suspension_applied: input.vat_suspension_applied,
        vat_suspension_cert_number: input.vat_suspension_cert_number,
        vat_suspension_po_ref: input.vat_suspension_po_ref,
        statut: "BROUILLON",
        total_brut_ht: input.total_brut_ht,
        total_remise: input.total_remise,
        total_net_ht: input.total_net_ht,
        total_fodec: input.total_fodec,
        total_base_tva: input.total_base_tva,
        total_tva: input.total_tva,
        total_tva_suspendue: input.total_tva_suspendue,
        total_ttc: input.total_ttc,
        vat_breakdown_json: input.vat_breakdown_json,
        fournisseur_snapshot_json: input.fournisseur_snapshot_json,
        notes: input.notes,
        created_by: input.created_by,
        updated_by: input.created_by,
        lignes: {
          create: input.lignes.map((l) => ({
            tenant_id: tenantId,
            commande_ligne_id: l.commande_ligne_id,
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            unite_code_snapshot: l.unite_code_snapshot,
            qte_recue: l.qte_recue,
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
      include: BR_INCLUDE
    });
    return mapGoodsReceipt(created);
  }

  async updateDraft(
    tenantId: string,
    id: string,
    input: UpdateGoodsReceiptRepoInput,
    tx?: StockTx
  ): Promise<GoodsReceiptRecord> {
    const run = async (db: StockTx): Promise<GoodsReceiptRecord> => {
      await db.goodsReceiptLine.deleteMany({
        where: { tenant_id: tenantId, bon_reception_id: id }
      });
      const updated = await db.goodsReceipt.update({
        where: { id },
        data: {
          exercice_comptable: input.exercice_comptable,
          commande_id: input.commande_id,
          fournisseur_id: input.fournisseur_id,
          depot_id: input.depot_id,
          date_reception: input.date_reception,
          reference_bl_fournisseur: input.reference_bl_fournisseur,
          vat_suspension_applied: input.vat_suspension_applied,
          vat_suspension_cert_number: input.vat_suspension_cert_number,
          vat_suspension_po_ref: input.vat_suspension_po_ref,
          total_brut_ht: input.total_brut_ht,
          total_remise: input.total_remise,
          total_net_ht: input.total_net_ht,
          total_fodec: input.total_fodec,
          total_base_tva: input.total_base_tva,
          total_tva: input.total_tva,
          total_tva_suspendue: input.total_tva_suspendue,
          total_ttc: input.total_ttc,
          vat_breakdown_json: input.vat_breakdown_json,
          fournisseur_snapshot_json: input.fournisseur_snapshot_json,
          notes: input.notes,
          updated_by: input.updated_by,
          version_lock: { increment: 1 },
          lignes: {
            create: input.lignes.map((l) => ({
              tenant_id: tenantId,
              commande_ligne_id: l.commande_ligne_id,
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              unite_code_snapshot: l.unite_code_snapshot,
              qte_recue: l.qte_recue,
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
        include: BR_INCLUDE
      });
      if (updated.tenant_id !== tenantId) {
        throw new Error("Cross-tenant BR update blocked");
      }
      return mapGoodsReceipt(updated);
    };
    if (tx) return run(tx);
    return this.prisma.$transaction((innerTx) => run(innerTx));
  }

  async cancelDraft(
    tenantId: string,
    id: string,
    userId: string,
    tx?: StockTx
  ): Promise<GoodsReceiptRecord> {
    const db = tx ?? this.prisma;
    const updated = await db.goodsReceipt.update({
      where: { id },
      data: {
        statut: "ANNULE",
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: BR_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant BR cancel blocked");
    }
    return mapGoodsReceipt(updated);
  }

  async allocateNextLegalNumber(
    tx: StockTx,
    tenantId: string,
    exercice: number
  ): Promise<string> {
    await tx.$executeRaw`
      INSERT INTO com_sequence_document (id, tenant_id, document_type, exercice, dernier_numero, updated_at)
      VALUES (${crypto.randomUUID()}::uuid, ${tenantId}::uuid, 'GOODS_RECEIPT'::"SalesDocumentType", ${exercice}, 0, NOW())
      ON CONFLICT (tenant_id, document_type, exercice) DO NOTHING
    `;
    const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
      SELECT dernier_numero
      FROM com_sequence_document
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'GOODS_RECEIPT'::"SalesDocumentType"
        AND exercice = ${exercice}
      FOR UPDATE
    `;
    const nextSeq = (seqRows[0]?.dernier_numero ?? 0) + 1;
    await tx.$executeRaw`
      UPDATE com_sequence_document
      SET dernier_numero = ${nextSeq}, updated_at = NOW()
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'GOODS_RECEIPT'::"SalesDocumentType"
        AND exercice = ${exercice}
    `;
    return `BR-${exercice}-${String(nextSeq).padStart(5, "0")}`;
  }

  async incrementPoReceivedQuantitiesAndSyncStatus(
    tx: StockTx,
    tenantId: string,
    orderId: string,
    increments: ReadonlyArray<{ commandeLigneId: string; qteRecue: string }>,
    userId: string
  ): Promise<void> {
    const poLines = await tx.purchaseOrderLine.findMany({
      where: { tenant_id: tenantId, commande_id: orderId }
    });
    const incMap = new Map<string, bigint>();
    for (const item of increments) {
      incMap.set(
        item.commandeLigneId,
        (incMap.get(item.commandeLigneId) ?? 0n) + parseScaled3(item.qteRecue)
      );
    }

    let allReceived = true;
    let anyReceived = false;

    for (const line of poLines) {
      const prevRec = parseScaled3(toFixed3(line.qte_recue));
      const addRec = incMap.get(line.id) ?? 0n;
      const newRec = prevRec + addRec;
      const cmd = parseScaled3(toFixed3(line.qte_commandee));

      if (addRec > 0n) {
        await tx.purchaseOrderLine.update({
          where: { id: line.id },
          data: { qte_recue: formatScaled3(newRec) }
        });
      }
      if (newRec > 0n) anyReceived = true;
      if (newRec < cmd) allReceived = false;
    }

    const nextStatus: PurchaseOrderStatus = allReceived
      ? "RECUE"
      : anyReceived
        ? "RECUE_PARTIELLEMENT"
        : "VALIDE";

    await tx.purchaseOrder.update({
      where: { id: orderId },
      data: {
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
      numero_br: string;
      stock_mouvement_genere: boolean;
      validated_by: string;
      validated_at: Date;
    }
  ): Promise<GoodsReceiptRecord> {
    const updated = await tx.goodsReceipt.update({
      where: { id },
      data: {
        numero_br: params.numero_br,
        has_legal_number: true,
        statut: "VALIDE",
        stock_mouvement_genere: params.stock_mouvement_genere,
        validated_by: params.validated_by,
        validated_at: params.validated_at,
        updated_by: params.validated_by,
        version_lock: { increment: 1 }
      },
      include: BR_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant BR validate blocked");
    }
    return mapGoodsReceipt(updated);
  }
}
