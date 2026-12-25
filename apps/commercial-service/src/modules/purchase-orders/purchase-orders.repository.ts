import crypto from "node:crypto";
import type {
  ActiveStatus,
  ArticleStatus,
  LineDiscountType,
  Prisma,
  PrismaClient,
  PurchaseOrderStatus,
  StockManagementMode,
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

export type PurchaseOrderTx = Prisma.TransactionClient;

export interface PurchasingSupplierInfo {
  id: string;
  code: string;
  raison_sociale: string;
  matricule_fiscal: string | null;
  registre_rne: string | null;
  categorie_fournisseur: string;
  regime_tva: SupplierVatRegime;
  delai_paiement_jours: number;
  devise_defaut: string;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  statut: ActiveStatus;
}

export interface PurchasingWarehouseInfo {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
  est_defaut: boolean;
  statut: ActiveStatus;
}

export interface PurchasingArticleInfo {
  id: string;
  code: string;
  designation_fr: string;
  designation_ar: string | null;
  unite_code: string;
  soumis_fodec: boolean;
  mode_gestion_stock: StockManagementMode;
  tva_defaut_id: string;
  statut: ArticleStatus;
}

export interface PurchasingVatRateInfo {
  id: string;
  code: string;
  taux: string;
  statut: ActiveStatus;
}

export interface PurchaseOrderLineRecord {
  id: string;
  commande_id: string;
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_commandee: string;
  qte_recue: string;
  qte_restante_a_recevoir: string;
  qte_facturee: string;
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

export interface PurchaseOrderRecord {
  id: string;
  tenant_id: string;
  numero_commande: string;
  exercice_comptable: number;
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
  date_commande: string;
  date_livraison_prevue: string | null;
  reference_devis_fournisseur: string | null;
  vat_suspension_applied: boolean;
  vat_suspension_cert_number: string | null;
  vat_suspension_po_ref: string | null;
  statut: PurchaseOrderStatus;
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
  motif_cloture_annul: string | null;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
  version_lock: number;
  lignes: PurchaseOrderLineRecord[];
  documentsLies: LinkedDocumentsGroup;
}

export interface ListPurchaseOrdersFilter {
  fournisseur_id?: string;
  statut?: PurchaseOrderStatus;
  date_from?: string;
  date_to?: string;
  search?: string;
  page: number;
  limit: number;
}

export interface CreatePurchaseOrderLineRepoInput {
  ordre: number;
  article_id: string | null;
  code_article_snapshot: string;
  designation_snapshot_fr: string;
  designation_snapshot_ar: string | null;
  unite_code_snapshot: string;
  qte_commandee: string;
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

export interface CreatePurchaseOrderRepoInput {
  numero_commande: string;
  exercice_comptable: number;
  fournisseur_id: string;
  depot_id: string | null;
  date_commande: Date;
  date_livraison_prevue: Date | null;
  reference_devis_fournisseur: string | null;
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
  lignes: CreatePurchaseOrderLineRepoInput[];
}

export interface UpdatePurchaseOrderRepoInput {
  exercice_comptable: number;
  fournisseur_id: string;
  depot_id: string | null;
  date_commande: Date;
  date_livraison_prevue: Date | null;
  reference_devis_fournisseur: string | null;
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
  lignes: CreatePurchaseOrderLineRepoInput[];
}

export interface PurchaseOrdersRepository {
  runInTransaction<T>(fn: (tx: PurchaseOrderTx) => Promise<T>): Promise<T>;
  findFiscalParams(tenantId: string, tx?: PurchaseOrderTx): Promise<PurchasingFiscalParams>;
  findSupplierById(
    tenantId: string,
    id: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchasingSupplierInfo | null>;
  findWarehouseById(
    tenantId: string,
    id: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchasingWarehouseInfo | null>;
  findDefaultWarehouse(
    tenantId: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchasingWarehouseInfo | null>;
  findArticlesByIds(
    tenantId: string,
    ids: string[],
    tx?: PurchaseOrderTx
  ): Promise<PurchasingArticleInfo[]>;
  findVatRatesByIds(
    tenantId: string,
    ids: string[],
    tx?: PurchaseOrderTx
  ): Promise<PurchasingVatRateInfo[]>;
  allocateNextOrderNumber(
    tx: PurchaseOrderTx,
    tenantId: string,
    exercice: number
  ): Promise<string>;
  findAll(
    tenantId: string,
    filter: ListPurchaseOrdersFilter
  ): Promise<{ items: PurchaseOrderRecord[]; total: number }>;
  findById(
    tenantId: string,
    id: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord | null>;
  countNonCancelledLinkedInvoices(
    tenantId: string,
    orderId: string,
    tx?: PurchaseOrderTx
  ): Promise<number>;
  create(
    tenantId: string,
    input: CreatePurchaseOrderRepoInput,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord>;
  updateDraft(
    tenantId: string,
    id: string,
    input: UpdatePurchaseOrderRepoInput,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord>;
  markValidated(
    tenantId: string,
    id: string,
    userId: string,
    validatedAt: Date,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord>;
  markClosed(
    tenantId: string,
    id: string,
    userId: string,
    motif: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord>;
  markCancelled(
    tenantId: string,
    id: string,
    userId: string,
    motif: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord>;
}

const PO_INCLUDE = {
  fournisseur: {
    select: { id: true, code: true, raison_sociale: true, regime_tva: true }
  },
  depot: {
    select: { id: true, code: true, libelle_fr: true, libelle_ar: true }
  },
  lignes: {
    orderBy: { ordre: "asc" as const }
  },
  goods_receipts: {
    select: {
      id: true,
      numero_br: true,
      date_reception: true,
      statut: true,
      total_ttc: true
    },
    orderBy: { date_reception: "desc" as const }
  },
  supplier_invoices: {
    select: {
      id: true,
      numero_interne: true,
      numero_facture_fournisseur: true,
      date_facture: true,
      statut: true,
      net_a_payer_ttc: true
    },
    orderBy: { date_facture: "desc" as const }
  }
} as const;

type PrismaPurchaseOrderRow = Prisma.PurchaseOrderGetPayload<{
  include: typeof PO_INCLUDE;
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

function mapPurchaseOrder(row: PrismaPurchaseOrderRow): PurchaseOrderRecord {
  const docs = createEmptyLinkedDocuments();
  docs.tiers.push({
    docType: "SUPPLIER",
    id: row.fournisseur.id,
    numero: row.fournisseur.raison_sociale,
    extra: { codeTiers: row.fournisseur.code }
  });
  for (const br of row.goods_receipts) {
    docs.aval.push({
      docType: "GOODS_RECEIPT",
      id: br.id,
      numero: br.numero_br,
      date: formatIsoDateOnly(br.date_reception),
      statut: br.statut,
      montantTnd: toFixed3(br.total_ttc),
      relationStatut: br.statut === "ANNULE" ? "ANNULE" : null
    });
  }
  for (const inv of row.supplier_invoices) {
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
    numero_commande: row.numero_commande,
    exercice_comptable: row.exercice_comptable,
    fournisseur_id: row.fournisseur_id,
    fournisseur: row.fournisseur,
    depot_id: row.depot_id,
    depot: row.depot,
    date_commande: formatIsoDateOnlyStrict(row.date_commande),
    date_livraison_prevue: row.date_livraison_prevue
      ? formatIsoDateOnlyStrict(row.date_livraison_prevue)
      : null,
    reference_devis_fournisseur: row.reference_devis_fournisseur,
    vat_suspension_applied: row.vat_suspension_applied,
    vat_suspension_cert_number: row.vat_suspension_cert_number,
    vat_suspension_po_ref: row.vat_suspension_po_ref,
    statut: row.statut,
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
    motif_cloture_annul: row.motif_cloture_annul,
    created_at: row.created_at,
    created_by: row.created_by,
    updated_at: row.updated_at,
    updated_by: row.updated_by,
    version_lock: row.version_lock,
    lignes: row.lignes.map((l) => {
      const cmdScaled = parseScaled3(toFixed3(l.qte_commandee));
      const recScaled = parseScaled3(toFixed3(l.qte_recue));
      const remScaled = cmdScaled > recScaled ? cmdScaled - recScaled : 0n;
      return {
        id: l.id,
        commande_id: l.commande_id,
        ordre: l.ordre,
        article_id: l.article_id,
        code_article_snapshot: l.code_article_snapshot,
        designation_snapshot_fr: l.designation_snapshot_fr,
        designation_snapshot_ar: l.designation_snapshot_ar,
        unite_code_snapshot: l.unite_code_snapshot,
        qte_commandee: formatScaled3(cmdScaled),
        qte_recue: formatScaled3(recScaled),
        qte_restante_a_recevoir: formatScaled3(remScaled),
        qte_facturee: toFixed3(l.qte_facturee),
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
      };
    }),
    documentsLies: docs
  };
}

export class PrismaPurchaseOrdersRepository implements PurchaseOrdersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async runInTransaction<T>(fn: (tx: PurchaseOrderTx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx));
  }

  async findFiscalParams(
    tenantId: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchasingFiscalParams> {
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
    tx?: PurchaseOrderTx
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
    tx?: PurchaseOrderTx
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
    tx?: PurchaseOrderTx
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
    tx?: PurchaseOrderTx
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
    tx?: PurchaseOrderTx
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

  async allocateNextOrderNumber(
    tx: PurchaseOrderTx,
    tenantId: string,
    exercice: number
  ): Promise<string> {
    await tx.$executeRaw`
      INSERT INTO com_sequence_document (id, tenant_id, document_type, exercice, dernier_numero, updated_at)
      VALUES (${crypto.randomUUID()}::uuid, ${tenantId}::uuid, 'PURCHASE_ORDER'::"SalesDocumentType", ${exercice}, 0, NOW())
      ON CONFLICT (tenant_id, document_type, exercice) DO NOTHING
    `;
    const seqRows = await tx.$queryRaw<Array<{ dernier_numero: number }>>`
      SELECT dernier_numero
      FROM com_sequence_document
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'PURCHASE_ORDER'::"SalesDocumentType"
        AND exercice = ${exercice}
      FOR UPDATE
    `;
    const nextSeq = (seqRows[0]?.dernier_numero ?? 0) + 1;
    await tx.$executeRaw`
      UPDATE com_sequence_document
      SET dernier_numero = ${nextSeq}, updated_at = NOW()
      WHERE tenant_id = ${tenantId}::uuid
        AND document_type = 'PURCHASE_ORDER'::"SalesDocumentType"
        AND exercice = ${exercice}
    `;
    return `BCF-${exercice}-${String(nextSeq).padStart(5, "0")}`;
  }

  async findAll(
    tenantId: string,
    filter: ListPurchaseOrdersFilter
  ): Promise<{ items: PurchaseOrderRecord[]; total: number }> {
    const where: Prisma.PurchaseOrderWhereInput = {
      tenant_id: tenantId,
      ...(filter.fournisseur_id ? { fournisseur_id: filter.fournisseur_id } : {}),
      ...(filter.statut ? { statut: filter.statut } : {}),
      ...(filter.date_from || filter.date_to
        ? {
            date_commande: {
              ...(filter.date_from ? { gte: new Date(`${filter.date_from}T00:00:00.000Z`) } : {}),
              ...(filter.date_to ? { lte: new Date(`${filter.date_to}T23:59:59.999Z`) } : {})
            }
          }
        : {}),
      ...(filter.search
        ? {
            OR: [
              { numero_commande: { contains: filter.search, mode: "insensitive" } },
              { reference_devis_fournisseur: { contains: filter.search, mode: "insensitive" } },
              { fournisseur: { raison_sociale: { contains: filter.search, mode: "insensitive" } } },
              { fournisseur: { code: { contains: filter.search, mode: "insensitive" } } }
            ]
          }
        : {})
    };

    const [rows, total] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where,
        include: PO_INCLUDE,
        orderBy: [{ date_commande: "desc" }, { created_at: "desc" }],
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit
      }),
      this.prisma.purchaseOrder.count({ where })
    ]);

    return { items: rows.map(mapPurchaseOrder), total };
  }

  async findById(
    tenantId: string,
    id: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord | null> {
    const db = tx ?? this.prisma;
    const row = await db.purchaseOrder.findFirst({
      where: { tenant_id: tenantId, id },
      include: PO_INCLUDE
    });
    return row ? mapPurchaseOrder(row) : null;
  }

  async countNonCancelledLinkedInvoices(
    tenantId: string,
    orderId: string,
    tx?: PurchaseOrderTx
  ): Promise<number> {
    const db = tx ?? this.prisma;
    return db.supplierInvoice.count({
      where: {
        tenant_id: tenantId,
        commande_id: orderId,
        statut: { not: "ANNULEE" }
      }
    });
  }

  async create(
    tenantId: string,
    input: CreatePurchaseOrderRepoInput,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord> {
    const db = tx ?? this.prisma;
    const created = await db.purchaseOrder.create({
      data: {
        tenant_id: tenantId,
        numero_commande: input.numero_commande,
        exercice_comptable: input.exercice_comptable,
        fournisseur_id: input.fournisseur_id,
        depot_id: input.depot_id,
        date_commande: input.date_commande,
        date_livraison_prevue: input.date_livraison_prevue,
        reference_devis_fournisseur: input.reference_devis_fournisseur,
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
            ordre: l.ordre,
            article_id: l.article_id,
            code_article_snapshot: l.code_article_snapshot,
            designation_snapshot_fr: l.designation_snapshot_fr,
            designation_snapshot_ar: l.designation_snapshot_ar,
            unite_code_snapshot: l.unite_code_snapshot,
            qte_commandee: l.qte_commandee,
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
      include: PO_INCLUDE
    });
    return mapPurchaseOrder(created);
  }

  async updateDraft(
    tenantId: string,
    id: string,
    input: UpdatePurchaseOrderRepoInput,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord> {
    const run = async (db: PurchaseOrderTx): Promise<PurchaseOrderRecord> => {
      await db.purchaseOrderLine.deleteMany({
        where: { tenant_id: tenantId, commande_id: id }
      });
      const updated = await db.purchaseOrder.update({
        where: { id },
        data: {
          exercice_comptable: input.exercice_comptable,
          fournisseur_id: input.fournisseur_id,
          depot_id: input.depot_id,
          date_commande: input.date_commande,
          date_livraison_prevue: input.date_livraison_prevue,
          reference_devis_fournisseur: input.reference_devis_fournisseur,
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
              ordre: l.ordre,
              article_id: l.article_id,
              code_article_snapshot: l.code_article_snapshot,
              designation_snapshot_fr: l.designation_snapshot_fr,
              designation_snapshot_ar: l.designation_snapshot_ar,
              unite_code_snapshot: l.unite_code_snapshot,
              qte_commandee: l.qte_commandee,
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
        include: PO_INCLUDE
      });
      if (updated.tenant_id !== tenantId) {
        throw new Error("Cross-tenant PO update blocked");
      }
      return mapPurchaseOrder(updated);
    };
    if (tx) return run(tx);
    return this.prisma.$transaction((innerTx) => run(innerTx));
  }

  async markValidated(
    tenantId: string,
    id: string,
    userId: string,
    validatedAt: Date,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord> {
    const db = tx ?? this.prisma;
    const updated = await db.purchaseOrder.update({
      where: { id },
      data: {
        statut: "VALIDE",
        validated_by: userId,
        validated_at: validatedAt,
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: PO_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant PO validate blocked");
    }
    return mapPurchaseOrder(updated);
  }

  async markClosed(
    tenantId: string,
    id: string,
    userId: string,
    motif: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord> {
    const db = tx ?? this.prisma;
    const updated = await db.purchaseOrder.update({
      where: { id },
      data: {
        statut: "SOLDEE",
        motif_cloture_annul: motif,
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: PO_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant PO close blocked");
    }
    return mapPurchaseOrder(updated);
  }

  async markCancelled(
    tenantId: string,
    id: string,
    userId: string,
    motif: string,
    tx?: PurchaseOrderTx
  ): Promise<PurchaseOrderRecord> {
    const db = tx ?? this.prisma;
    const updated = await db.purchaseOrder.update({
      where: { id },
      data: {
        statut: "ANNULEE",
        motif_cloture_annul: motif,
        updated_by: userId,
        version_lock: { increment: 1 }
      },
      include: PO_INCLUDE
    });
    if (updated.tenant_id !== tenantId) {
      throw new Error("Cross-tenant PO cancel blocked");
    }
    return mapPurchaseOrder(updated);
  }
}
