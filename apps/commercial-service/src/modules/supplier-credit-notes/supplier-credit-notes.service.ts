import crypto from "node:crypto";
import type { Prisma } from "../../generated/prisma/index.js";
import { AppError } from "../../lib/errors.js";
import type { CommercialEventPublisher } from "../../lib/kafka.js";
import {
  assertVatSuspensionReferences,
  buildSupplierSnapshot,
  calculatePurchasingDocumentFiscal,
  parseIsoDateStrict,
  type PurchasingFiscalLineInput
} from "../../lib/purchasing-fiscal.js";
import { formatScaled3, parseScaled3 } from "../../lib/stock-cump.js";
import type { StockTx } from "../inventory/inventory.repository.js";
import type {
  InventoryService,
  StockWarningDto
} from "../inventory/inventory.service.js";
import type {
  CreateSupplierCreditNoteLineRepoInput,
  SupplierCreditNoteRecord,
  SupplierCreditNotesRepository
} from "./supplier-credit-notes.repository.js";
import type {
  CreateSupplierCreditNoteBody,
  ListSupplierCreditNotesQuery,
  UpdateSupplierCreditNoteBody
} from "./supplier-credit-notes.schema.js";

export interface SupplierCreditNoteActorContext {
  tenantId: string;
  userId: string;
  correlationId: string;
}

export interface SupplierCreditNotesListResponseDto {
  data: SupplierCreditNoteRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export class SupplierCreditNotesService {
  constructor(
    private readonly repository: SupplierCreditNotesRepository,
    private readonly inventoryService: InventoryService,
    private readonly eventPublisher: CommercialEventPublisher
  ) {}

  async list(
    ctx: SupplierCreditNoteActorContext,
    query: ListSupplierCreditNotesQuery
  ): Promise<SupplierCreditNotesListResponseDto> {
    const { items, total } = await this.repository.findAll(ctx.tenantId, {
      ...(query.fournisseur_id ? { fournisseur_id: query.fournisseur_id } : {}),
      ...(query.facture_origine_id ? { facture_origine_id: query.facture_origine_id } : {}),
      ...(query.statut ? { statut: query.statut } : {}),
      ...(query.date_from ? { date_from: query.date_from } : {}),
      ...(query.date_to ? { date_to: query.date_to } : {}),
      ...(query.search ? { search: query.search } : {}),
      page: query.page,
      limit: query.limit
    });

    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit))
      }
    };
  }

  async getById(
    ctx: SupplierCreditNoteActorContext,
    id: string
  ): Promise<SupplierCreditNoteRecord> {
    const creditNote = await this.repository.findById(ctx.tenantId, id);
    if (!creditNote) {
      throw new AppError(404, "ERR-ACH-CREDIT-NOTE-NOT-FOUND", "Supplier credit note not found");
    }
    return creditNote;
  }

  private async preparePayload(
    tenantId: string,
    body: CreateSupplierCreditNoteBody,
    excludeId?: string,
    tx?: StockTx
  ) {
    const supplier = await this.repository.findSupplierById(tenantId, body.fournisseur_id, tx);
    if (!supplier) {
      throw new AppError(404, "ERR-FRN-NOT-FOUND", "Supplier not found");
    }
    if (supplier.statut !== "ACTIF") {
      throw new AppError(409, "ERR-FRN-INACTIVE", "Supplier is inactive");
    }

    const normalizedNum = body.numero_avoir_fournisseur?.trim()
      ? body.numero_avoir_fournisseur.trim().toUpperCase()
      : null;

    if (normalizedNum) {
      const dup = await this.repository.existsActiveSupplierCreditNoteNumber(
        tenantId,
        supplier.id,
        normalizedNum,
        excludeId,
        tx
      );
      if (dup) {
        throw new AppError(
          409,
          "ERR-ACH-DUPLICATE-SUPPLIER-CREDIT-NOTE",
          `Supplier credit note number "${normalizedNum}" already exists for this supplier`
        );
      }
    }

    let originInvoice = null;
    if (body.facture_origine_id) {
      originInvoice = await this.repository.findInvoiceForCreditNote(
        tenantId,
        body.facture_origine_id,
        tx
      );
      if (!originInvoice) {
        throw new AppError(404, "ERR-ACH-INVOICE-NOT-FOUND", "Origin supplier invoice not found");
      }
      if (originInvoice.fournisseur_id !== supplier.id) {
        throw new AppError(
          400,
          "ERR-ACH-SUPPLIER-MISMATCH",
          "Origin invoice belongs to a different supplier"
        );
      }
      if (originInvoice.statut === "BROUILLON" || originInvoice.statut === "ANNULEE") {
        throw new AppError(
          409,
          "ERR-ACH-INVOICE-INVALID-STATUS",
          "Origin supplier invoice must be validated"
        );
      }
    }

    const depotId: string | null = body.depot_id ?? null;
    if (body.retour_stock) {
      if (!depotId) {
        throw new AppError(
          400,
          "ERR-STK-WAREHOUSE-REQUIRED",
          "Warehouse is required when retour_stock is enabled",
          [{ field: "depot_id", reason: "required" }]
        );
      }
      const depot = await this.repository.findWarehouseById(tenantId, depotId, tx);
      if (!depot) {
        throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
      }
      if (depot.statut !== "ACTIF") {
        throw new AppError(409, "ERR-STK-WAREHOUSE-INACTIVE", "Warehouse is inactive");
      }
    } else if (depotId) {
      const depot = await this.repository.findWarehouseById(tenantId, depotId, tx);
      if (!depot) {
        throw new AppError(404, "ERR-STK-WAREHOUSE-NOT-FOUND", "Warehouse not found");
      }
    }

    const originLineMap = new Map((originInvoice?.lignes ?? []).map((l) => [l.id, l]));
    const articleIds = new Set<string>();
    const vatIds = new Set<string>();

    for (const line of body.lignes) {
      const invLine = line.facture_ligne_id
        ? originLineMap.get(line.facture_ligne_id) ?? null
        : null;
      if (line.facture_ligne_id && !invLine) {
        throw new AppError(404, "ERR-ACH-INVOICE-LINE-NOT-FOUND", "Origin invoice line not found");
      }
      const effArt = line.article_id ?? invLine?.article_id ?? null;
      if (effArt) articleIds.add(effArt);
      const effVat = line.tva_id ?? invLine?.tva_id;
      if (effVat) vatIds.add(effVat);
    }

    const articles = await this.repository.findArticlesByIds(
      tenantId,
      Array.from(articleIds),
      tx
    );
    const articleMap = new Map(articles.map((a) => [a.id, a]));
    for (const a of articles) {
      vatIds.add(a.tva_defaut_id);
    }

    const vatRates = await this.repository.findVatRatesByIds(
      tenantId,
      Array.from(vatIds),
      tx
    );
    const vatMap = new Map(vatRates.map((v) => [v.id, v]));

    const vatSuspensionApplied =
      body.vat_suspension_applied ??
      originInvoice?.vat_suspension_applied ??
      supplier.regime_tva === "SUSPENSION";
    const vatCert =
      body.vat_suspension_cert_number !== undefined
        ? body.vat_suspension_cert_number
        : (originInvoice?.vat_suspension_cert_number ?? null);
    const vatPoRef =
      body.vat_suspension_po_ref !== undefined
        ? body.vat_suspension_po_ref
        : (originInvoice?.vat_suspension_po_ref ?? null);

    const fiscalParams = await this.repository.findFiscalParams(tenantId, tx);

    const fiscalInputs: PurchasingFiscalLineInput[] = [];
    const lineMeta: Array<{
      facture_ligne_id: string | null;
      ordre: number;
      article_id: string | null;
      code_article_snapshot: string;
      designation_snapshot_fr: string;
      designation_snapshot_ar: string | null;
      unite_code_snapshot: string;
      quantite: string;
      prix_unitaire_ht: string;
      discount_type: "NONE" | "PERCENT" | "FIXED";
      taux_remise_pct: string;
      remise_fixe_tnd: string;
      soumis_fodec: boolean;
      tva_id: string;
      tva_code_snapshot: string;
    }> = [];

    body.lignes.forEach((line, idx) => {
      const invLine = line.facture_ligne_id
        ? originLineMap.get(line.facture_ligne_id) ?? null
        : null;
      const effArtId = line.article_id ?? invLine?.article_id ?? null;
      const art = effArtId ? articleMap.get(effArtId) ?? null : null;
      if (effArtId && !art) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "Article not found");
      }

      const tvaId = line.tva_id ?? invLine?.tva_id ?? art?.tva_defaut_id;
      if (!tvaId) {
        throw new AppError(400, "ERR-REF-VAT-REQUIRED", "VAT rate is required");
      }
      const vat = vatMap.get(tvaId);
      if (!vat) {
        throw new AppError(404, "ERR-REF-NOT-FOUND", "VAT rate not found");
      }

      const qtyNorm = formatScaled3(parseScaled3(line.quantite));
      const priceNorm = formatScaled3(
        parseScaled3(line.prix_unitaire_ht ?? invLine?.prix_unitaire_ht ?? "0.000")
      );
      const discountType = line.discount_type ?? invLine?.discount_type ?? "PERCENT";
      const tauxRemiseNorm = Number(
        line.taux_remise_pct ?? invLine?.taux_remise_pct ?? "0.00"
      ).toFixed(2);
      const remiseFixeNorm = formatScaled3(
        parseScaled3(line.remise_fixe_tnd ?? invLine?.remise_fixe_tnd ?? "0.000")
      );
      const soumisFodec =
        line.soumis_fodec ?? invLine?.soumis_fodec ?? art?.soumis_fodec ?? false;

      const designationFr =
        line.designation_fr?.trim() ||
        invLine?.designation_snapshot_fr ||
        art?.designation_fr ||
        "";
      if (!designationFr) {
        throw new AppError(400, "ERR-ACH-LINE-INVALID", "Line designation is required");
      }

      fiscalInputs.push({
        lineId: `avf-line-${idx + 1}`,
        quantite: qtyNorm,
        prixUnitaireHt: priceNorm,
        discountType,
        tauxRemisePct: tauxRemiseNorm,
        remiseFixeTnd: remiseFixeNorm,
        soumisFodec,
        tvaCode: vat.code,
        tauxTvaPct: vat.taux
      });

      lineMeta.push({
        facture_ligne_id: invLine?.id ?? null,
        ordre: idx + 1,
        article_id: art?.id ?? null,
        code_article_snapshot: art?.code ?? invLine?.code_article_snapshot ?? "LIBRE",
        designation_snapshot_fr: designationFr,
        designation_snapshot_ar:
          line.designation_ar !== undefined
            ? line.designation_ar
            : (invLine?.designation_snapshot_ar ?? art?.designation_ar ?? null),
        unite_code_snapshot:
          line.unite_code?.trim() || invLine?.unite_code_snapshot || art?.unite_code || "U",
        quantite: qtyNorm,
        prix_unitaire_ht: priceNorm,
        discount_type: discountType,
        taux_remise_pct: tauxRemiseNorm,
        remise_fixe_tnd: remiseFixeNorm,
        soumis_fodec: soumisFodec,
        tva_id: vat.id,
        tva_code_snapshot: vat.code
      });
    });

    const dateAvoir = parseIsoDateStrict(body.date_avoir);
    const computed = calculatePurchasingDocumentFiscal({
      documentType: "CREDIT_NOTE",
      documentDateIso: body.date_avoir,
      supplierVatRegime: supplier.regime_tva,
      vatSuspensionApplied,
      vatSuspensionCertNumber: vatCert,
      vatSuspensionPoRef: vatPoRef,
      applyStampDuty: body.rembourser_timbre,
      fiscalParams,
      lines: fiscalInputs
    });

    const repoLines: CreateSupplierCreditNoteLineRepoInput[] = lineMeta.map((meta, idx) => {
      const calc = computed.lines[idx]!;
      return {
        ...meta,
        taux_tva_theorique: calc.taux_tva_theorique,
        taux_tva_effectif: calc.taux_tva_effectif,
        brut_ht: calc.brut_ht,
        montant_remise: calc.montant_remise,
        net_ht: calc.net_ht,
        montant_fodec: calc.montant_fodec,
        base_tva: calc.base_tva,
        montant_tva: calc.montant_tva,
        montant_ttc: calc.montant_ttc
      };
    });

    return {
      supplier,
      normalizedNum,
      originInvoice,
      depotId,
      dateAvoir,
      exercice: dateAvoir.getUTCFullYear(),
      vatSuspensionApplied: computed.vat_suspension_applied,
      vatCert: vatCert?.trim() || null,
      vatPoRef: vatPoRef?.trim() || null,
      computed,
      repoLines
    };
  }

  async create(
    ctx: SupplierCreditNoteActorContext,
    body: CreateSupplierCreditNoteBody
  ): Promise<SupplierCreditNoteRecord> {
    const prepared = await this.preparePayload(ctx.tenantId, body);
    const draftNumber = `BROUIL-AVF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    try {
      return await this.repository.createDraft(ctx.tenantId, {
        numero_interne: draftNumber,
        numero_avoir_fournisseur: prepared.normalizedNum,
        exercice_comptable: prepared.exercice,
        fournisseur_id: prepared.supplier.id,
        facture_origine_id: prepared.originInvoice?.id ?? null,
        date_avoir: prepared.dateAvoir,
        motif: body.motif.trim(),
        retour_stock: body.retour_stock,
        depot_id: prepared.depotId,
        rembourser_timbre: body.rembourser_timbre,
        vat_suspension_applied: prepared.vatSuspensionApplied,
        vat_suspension_cert_number: prepared.vatCert,
        vat_suspension_po_ref: prepared.vatPoRef,
        montant_brut_ht: prepared.computed.total_brut_ht,
        total_remise: prepared.computed.total_remise,
        montant_ht: prepared.computed.total_net_ht,
        montant_fodec: prepared.computed.total_fodec,
        total_base_tva: prepared.computed.total_base_tva,
        montant_tva: prepared.computed.total_tva,
        total_tva_suspendue: prepared.computed.total_tva_suspendue,
        timbre_fiscal: prepared.computed.timbre_fiscal,
        montant_ttc: prepared.computed.total_ttc,
        ventilation_tva_json: prepared.computed.vat_breakdown as unknown as Prisma.InputJsonValue,
        fournisseur_snapshot_json: buildSupplierSnapshot(
          prepared.supplier
        ) as Prisma.InputJsonValue,
        created_by: ctx.userId,
        lignes: prepared.repoLines
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new AppError(
          409,
          "ERR-ACH-DUPLICATE-SUPPLIER-CREDIT-NOTE",
          "Supplier credit note number already exists for this supplier"
        );
      }
      throw err;
    }
  }

  async update(
    ctx: SupplierCreditNoteActorContext,
    id: string,
    body: UpdateSupplierCreditNoteBody
  ): Promise<SupplierCreditNoteRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-CREDIT-NOTE-NOT-FOUND", "Supplier credit note not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-ACH-CREDIT-NOTE-IMMUTABLE",
        "Validated or cancelled supplier credit notes are immutable"
      );
    }
    if (body.version_lock !== undefined && body.version_lock !== existing.version_lock) {
      throw new AppError(
        409,
        "ERR-CONCURRENCY-CONFLICT",
        "Supplier credit note has been modified by another user"
      );
    }

    const prepared = await this.preparePayload(ctx.tenantId, body, id);

    try {
      return await this.repository.updateDraft(ctx.tenantId, id, {
        numero_avoir_fournisseur: prepared.normalizedNum,
        exercice_comptable: prepared.exercice,
        fournisseur_id: prepared.supplier.id,
        facture_origine_id: prepared.originInvoice?.id ?? null,
        date_avoir: prepared.dateAvoir,
        motif: body.motif.trim(),
        retour_stock: body.retour_stock,
        depot_id: prepared.depotId,
        rembourser_timbre: body.rembourser_timbre,
        vat_suspension_applied: prepared.vatSuspensionApplied,
        vat_suspension_cert_number: prepared.vatCert,
        vat_suspension_po_ref: prepared.vatPoRef,
        montant_brut_ht: prepared.computed.total_brut_ht,
        total_remise: prepared.computed.total_remise,
        montant_ht: prepared.computed.total_net_ht,
        montant_fodec: prepared.computed.total_fodec,
        total_base_tva: prepared.computed.total_base_tva,
        montant_tva: prepared.computed.total_tva,
        total_tva_suspendue: prepared.computed.total_tva_suspendue,
        timbre_fiscal: prepared.computed.timbre_fiscal,
        montant_ttc: prepared.computed.total_ttc,
        ventilation_tva_json: prepared.computed.vat_breakdown as unknown as Prisma.InputJsonValue,
        fournisseur_snapshot_json: buildSupplierSnapshot(
          prepared.supplier
        ) as Prisma.InputJsonValue,
        updated_by: ctx.userId,
        lignes: prepared.repoLines
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new AppError(
          409,
          "ERR-ACH-DUPLICATE-SUPPLIER-CREDIT-NOTE",
          "Supplier credit note number already exists for this supplier"
        );
      }
      throw err;
    }
  }

  async cancel(
    ctx: SupplierCreditNoteActorContext,
    id: string
  ): Promise<SupplierCreditNoteRecord> {
    const existing = await this.repository.findById(ctx.tenantId, id);
    if (!existing) {
      throw new AppError(404, "ERR-ACH-CREDIT-NOTE-NOT-FOUND", "Supplier credit note not found");
    }
    if (existing.statut !== "BROUILLON") {
      throw new AppError(
        409,
        "ERR-ACH-CREDIT-NOTE-IMMUTABLE",
        "Only draft supplier credit notes can be cancelled"
      );
    }
    return this.repository.cancelDraft(ctx.tenantId, id, ctx.userId);
  }

  async validate(
    ctx: SupplierCreditNoteActorContext,
    id: string
  ): Promise<{ credit_note: SupplierCreditNoteRecord; warnings: StockWarningDto[] }> {
    const { creditNote, warnings } = await this.repository.runInTransaction(async (tx) => {
      const existing = await this.repository.findById(ctx.tenantId, id, tx);
      if (!existing) {
        throw new AppError(
          404,
          "ERR-ACH-CREDIT-NOTE-NOT-FOUND",
          "Supplier credit note not found"
        );
      }
      if (existing.statut !== "BROUILLON") {
        throw new AppError(
          409,
          "ERR-ACH-CREDIT-NOTE-IMMUTABLE",
          "Only draft supplier credit notes can be validated"
        );
      }

      assertVatSuspensionReferences({
        vatSuspensionApplied: existing.vat_suspension_applied,
        certNumber: existing.vat_suspension_cert_number,
        poRef: existing.vat_suspension_po_ref
      });

      // Check cumulative credit notes against origin invoice
      if (existing.facture_origine_id) {
        const originInvoice = await this.repository.findInvoiceForCreditNote(
          ctx.tenantId,
          existing.facture_origine_id,
          tx
        );
        if (!originInvoice) {
          throw new AppError(404, "ERR-ACH-INVOICE-NOT-FOUND", "Origin invoice not found");
        }
        const alreadyCredited = await this.repository.sumValidatedCreditNotesForInvoice(
          ctx.tenantId,
          originInvoice.id,
          tx
        );
        const totalCredited =
          parseScaled3(alreadyCredited) + parseScaled3(existing.montant_ttc);
        const invoiceTotal = parseScaled3(originInvoice.net_a_payer_ttc);
        if (totalCredited > invoiceTotal) {
          throw new AppError(
            409,
            "ERR-ACH-CREDIT-EXCEEDS-INVOICE",
            "Cumulative supplier credit notes exceed the origin supplier invoice total",
            [
              { field: "facture_origine_id", reason: originInvoice.id },
              { field: "invoice_total", reason: originInvoice.net_a_payer_ttc },
              { field: "cumul_avoirs", reason: formatScaled3(totalCredited) }
            ]
          );
        }
      }

      const legalNumber = await this.repository.allocateNextLegalNumber(
        tx,
        ctx.tenantId,
        existing.exercice_comptable
      );

      const collectedWarnings: StockWarningDto[] = [];
      let anyStockMovement = false;

      if (existing.retour_stock) {
        if (!existing.depot_id) {
          throw new AppError(
            400,
            "ERR-STK-WAREHOUSE-REQUIRED",
            "Warehouse is required when retour_stock is enabled"
          );
        }
        const creditDate = parseIsoDateStrict(existing.date_avoir);
        await this.inventoryService.assertPeriodNotLocked(tx, ctx.tenantId, creditDate);

        for (const line of existing.lignes) {
          if (!line.article_id) continue;
          const exec = await this.inventoryService.recordExit(tx, {
            tenantId: ctx.tenantId,
            userId: ctx.userId,
            depotId: existing.depot_id,
            articleId: line.article_id,
            typeMouvement: "RETOUR_FOURNISSEUR",
            quantite: line.quantite,
            sourceDocType: "SUPPLIER_CREDIT_NOTE",
            sourceDocId: existing.id,
            sourceDocNumero: legalNumber,
            motif: existing.motif,
            dateMouvement: creditDate
          });
          if (!exec.skipped) {
            anyStockMovement = true;
            collectedWarnings.push(...exec.warnings);
          }
        }
      }

      if (existing.facture_origine_id) {
        await this.repository.applyCreditNoteToInvoiceBalance(
          tx,
          ctx.tenantId,
          existing.facture_origine_id,
          existing.montant_ttc,
          ctx.userId
        );
      }

      const validated = await this.repository.markValidated(tx, ctx.tenantId, existing.id, {
        numero_interne: legalNumber,
        stock_mouvement_genere: anyStockMovement,
        validated_by: ctx.userId,
        validated_at: new Date()
      });

      return { creditNote: validated, warnings: collectedWarnings };
    });

    await this.eventPublisher.publish({
      event_id: crypto.randomUUID(),
      event_type: "commercial.purchase.credit_note.validated",
      event_version: 1,
      timestamp: new Date().toISOString(),
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      correlation_id: ctx.correlationId,
      payload: {
        supplier_credit_note_id: creditNote.id,
        numero_interne: creditNote.numero_interne,
        fournisseur_id: creditNote.fournisseur_id,
        facture_origine_id: creditNote.facture_origine_id,
        retour_stock: creditNote.retour_stock,
        montant_ttc: creditNote.montant_ttc
      }
    });

    return { credit_note: creditNote, warnings };
  }
}
