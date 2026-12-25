import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, CheckCircle2, FileMinus2, PackageCheck, Save, XCircle } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Skeleton
} from "@repo/ui";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { useSuppliersQuery, useWarehousesQuery } from "../../features/inventory/hooks.js";
import {
  useCancelSupplierInvoiceMutation,
  useCreateSupplierInvoiceMutation,
  useGoodsReceiptsQuery,
  useSupplierInvoiceQuery,
  useUpdateSupplierInvoiceMutation,
  useValidateSupplierInvoiceMutation
} from "../../features/purchasing/hooks.js";
import {
  createEmptyPurchasingLine,
  PurchasingLinesEditor,
  type EditablePurchasingLine
} from "../../features/purchasing/purchasing-lines-editor.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { useVatRatesQuery } from "../../features/referentials/vat-hooks.js";
import { ApiError } from "../../lib/api-client.js";
import { getDocumentStatusBadgeVariant } from "../../lib/document-links.js";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function SupplierInvoiceWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const fromReceiptId = searchParams.get("fromReceiptId") ?? undefined;
  const preselectedSupplierId = searchParams.get("supplierId") ?? "";
  const isNew = !id;
  const { t } = useTranslation(["purchasing", "common", "errors"]);
  const navigate = useNavigate();

  const invQuery = useSupplierInvoiceQuery(id);
  const suppliersQuery = useSuppliersQuery({ statut: "ACTIF", limit: 100 });
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const vatQuery = useVatRatesQuery({ statut: "ACTIF" });

  const createMut = useCreateSupplierInvoiceMutation();
  const updateMut = useUpdateSupplierInvoiceMutation();
  const validateMut = useValidateSupplierInvoiceMutation();
  const cancelMut = useCancelSupplierInvoiceMutation();

  const suppliers = suppliersQuery.data?.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const articles = articlesQuery.data ?? [];
  const vatRates = vatQuery.data ?? [];
  const defaultWarehouse = warehouses.find((w) => w.est_defaut) ?? warehouses[0];

  const [fournisseurId, setFournisseurId] = React.useState(preselectedSupplierId);
  const [numeroFournisseur, setNumeroFournisseur] = React.useState("");
  const [depotId, setDepotId] = React.useState("");
  const [dateFacture, setDateFacture] = React.useState(todayIso());
  const [dateEcheance, setDateEcheance] = React.useState("");
  const [applyStampDuty, setApplyStampDuty] = React.useState(true);
  const [vatSuspension, setVatSuspension] = React.useState(false);
  const [vatCert, setVatCert] = React.useState("");
  const [vatPoRef, setVatPoRef] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<EditablePurchasingLine[]>([]);
  const [selectedReceiptIds, setSelectedReceiptIds] = React.useState<string[]>(
    fromReceiptId ? [fromReceiptId] : []
  );
  const [autoImported, setAutoImported] = React.useState(false);

  const supplierReceiptsQuery = useGoodsReceiptsQuery({
    fournisseur_id: fournisseurId || undefined,
    limit: 50
  });

  const billableReceipts = React.useMemo(
    () =>
      (supplierReceiptsQuery.data?.data ?? []).filter(
        (br) =>
          (br.statut === "VALIDE" || br.statut === "FACTURE_PARTIELLEMENT") &&
          br.lignes.some((l) => Number(l.qte_restante_a_facturer) > 0)
      ),
    [supplierReceiptsQuery.data]
  );

  React.useEffect(() => {
    if (isNew && defaultWarehouse && !depotId) {
      setDepotId(defaultWarehouse.id);
    }
  }, [isNew, defaultWarehouse, depotId]);

  React.useEffect(() => {
    if (isNew && !fromReceiptId && lines.length === 0 && vatRates.length > 0) {
      setLines([createEmptyPurchasingLine(vatRates[0]!.id)]);
    }
  }, [isNew, fromReceiptId, lines.length, vatRates]);

  // Auto-import receipt if navigated from a BR
  React.useEffect(() => {
    if (!isNew || !fromReceiptId || autoImported || billableReceipts.length === 0) return;
    const target = billableReceipts.find((b) => b.id === fromReceiptId);
    if (!target) return;
    const imported: EditablePurchasingLine[] = target.lignes
      .filter((l) => Number(l.qte_restante_a_facturer) > 0)
      .map((l) => ({
        key: l.id,
        br_ligne_id: l.id,
        commande_ligne_id: l.commande_ligne_id,
        article_id: l.article_id ?? "",
        designation_fr: l.designation_snapshot_fr,
        unite_code: l.unite_code_snapshot,
        quantite: l.qte_restante_a_facturer,
        prix_unitaire_ht: l.prix_unitaire_ht,
        taux_remise_pct: l.taux_remise_pct,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }));
    if (imported.length > 0) {
      setLines(imported);
      setAutoImported(true);
    }
  }, [isNew, fromReceiptId, autoImported, billableReceipts]);

  React.useEffect(() => {
    const inv = invQuery.data;
    if (!inv) return;
    setFournisseurId(inv.fournisseur_id);
    setNumeroFournisseur(inv.numero_facture_fournisseur);
    setDepotId(inv.depot_id ?? "");
    setDateFacture(inv.date_facture);
    setDateEcheance(inv.date_echeance);
    setApplyStampDuty(inv.timbre_fiscal_applique);
    setVatSuspension(inv.vat_suspension_applied);
    setVatCert(inv.vat_suspension_cert_number ?? "");
    setVatPoRef(inv.vat_suspension_po_ref ?? "");
    setNotes(inv.notes ?? "");
    setLines(
      inv.lignes.map((l) => ({
        key: l.id,
        br_ligne_id: l.br_ligne_id,
        commande_ligne_id: l.commande_ligne_id,
        article_id: l.article_id ?? "",
        designation_fr: l.designation_snapshot_fr,
        unite_code: l.unite_code_snapshot,
        quantite: l.quantite,
        prix_unitaire_ht: l.prix_unitaire_ht,
        taux_remise_pct: l.taux_remise_pct,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }))
    );
  }, [invQuery.data]);

  const inv = invQuery.data;
  const readOnly = !isNew && inv?.statut !== "BROUILLON";
  const selectedSupplier = suppliers.find((s) => s.id === fournisseurId);
  const articleMap = React.useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);

  const hasDirectStockedLines = React.useMemo(
    () =>
      lines.some((l) => {
        if (l.br_ligne_id || !l.article_id) return false;
        const art = articleMap.get(l.article_id);
        return Boolean(art && (art.mode_gestion_stock ?? "NON_STOCKE") !== "NON_STOCKE");
      }),
    [lines, articleMap]
  );

  const handleImportReceipts = () => {
    const chosen = billableReceipts.filter((b) => selectedReceiptIds.includes(b.id));
    const imported: EditablePurchasingLine[] = [];
    for (const br of chosen) {
      for (const l of br.lignes) {
        if (Number(l.qte_restante_a_facturer) <= 0) continue;
        imported.push({
          key: l.id,
          br_ligne_id: l.id,
          commande_ligne_id: l.commande_ligne_id,
          article_id: l.article_id ?? "",
          designation_fr: l.designation_snapshot_fr,
          unite_code: l.unite_code_snapshot,
          quantite: l.qte_restante_a_facturer,
          prix_unitaire_ht: l.prix_unitaire_ht,
          taux_remise_pct: l.taux_remise_pct,
          soumis_fodec: l.soumis_fodec,
          tva_id: l.tva_id
        });
      }
    }
    if (imported.length > 0) {
      setLines(imported);
    }
  };

  const resolveError = (err: unknown) => {
    if (err instanceof ApiError) {
      const k = `errors:api.${err.code}`;
      const tr = t(k);
      return tr !== k ? tr : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const handleSave = async () => {
    if (!fournisseurId || !numeroFournisseur.trim() || lines.length === 0) return;
    const payload = {
      fournisseur_id: fournisseurId,
      numero_facture_fournisseur: numeroFournisseur.trim(),
      depot_id: depotId || null,
      date_facture: dateFacture,
      date_echeance: dateEcheance || null,
      timbre_fiscal_applique: applyStampDuty,
      vat_suspension_applied: vatSuspension,
      vat_suspension_cert_number: vatCert.trim() || null,
      vat_suspension_po_ref: vatPoRef.trim() || null,
      notes: notes.trim() || null,
      ...(inv ? { version_lock: inv.version_lock } : {}),
      lignes: lines.map((l) => ({
        br_ligne_id: l.br_ligne_id ?? null,
        commande_ligne_id: l.commande_ligne_id ?? null,
        article_id: l.article_id || null,
        designation_fr: l.designation_fr.trim(),
        unite_code: l.unite_code.trim() || "U",
        quantite: l.quantite,
        prix_unitaire_ht: l.prix_unitaire_ht,
        discount_type: "PERCENT",
        taux_remise_pct: l.taux_remise_pct || "0.00",
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }))
    };

    try {
      if (isNew) {
        const created = await createMut.mutateAsync(payload);
        toast.success(t("purchasing:invoices.toasts.created"));
        navigate(`/purchases/invoices/${created.id}`, { replace: true });
      } else {
        await updateMut.mutateAsync({ id: id!, payload });
        toast.success(t("purchasing:invoices.toasts.updated"));
      }
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  const handleValidate = async () => {
    if (!id) return;
    try {
      await validateMut.mutateAsync(id);
      toast.success(t("purchasing:invoices.toasts.validated"));
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  const handleCancel = async () => {
    if (!id) return;
    try {
      await cancelMut.mutateAsync(id);
      toast.success(t("purchasing:invoices.toasts.cancelled"));
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  if (!isNew && invQuery.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!isNew && invQuery.isError) {
    return <ErrorState onRetry={() => void invQuery.refetch()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/purchases/invoices")}>
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {isNew
                  ? t("purchasing:invoices.newTitle")
                  : t("purchasing:invoices.editTitle", { numero: inv?.numero_interne ?? "" })}
              </h1>
              {inv ? (
                <Badge variant={getDocumentStatusBadgeVariant(inv.statut)}>
                  {t(`common:linkedDocuments.statuses.${inv.statut}`)}
                </Badge>
              ) : null}
              {inv?.stock_mouvement_genere ? (
                <Badge variant="success">{t("purchasing:common.stockGenerated")}</Badge>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!readOnly ? (
            <Can permission="supplier_invoice:create">
              <Button
                onClick={() => void handleSave()}
                disabled={
                  createMut.isPending ||
                  updateMut.isPending ||
                  !fournisseurId ||
                  !numeroFournisseur.trim()
                }
              >
                <Save className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:common.saveDraft")}
              </Button>
            </Can>
          ) : null}

          {!isNew && inv?.statut === "BROUILLON" ? (
            <>
              <Can permission="supplier_invoice:validate">
                <Button onClick={() => void handleValidate()} disabled={validateMut.isPending}>
                  <CheckCircle2 className="h-4 w-4 me-1.5" aria-hidden="true" />
                  {t("purchasing:common.validate")}
                </Button>
              </Can>
              <Can permission="supplier_invoice:create">
                <Button
                  variant="destructive"
                  onClick={() => void handleCancel()}
                  disabled={cancelMut.isPending}
                >
                  <XCircle className="h-4 w-4 me-1.5" aria-hidden="true" />
                  {t("purchasing:common.cancel")}
                </Button>
              </Can>
            </>
          ) : null}

          {!isNew &&
          (inv?.statut === "VALIDEE" ||
            inv?.statut === "PARTIELLEMENT_REGLEE" ||
            inv?.statut === "REGLEE") ? (
            <Can permission="supplier_credit_note:create">
              <Button
                onClick={() => navigate(`/purchases/credit-notes/new?fromInvoiceId=${inv.id}`)}
              >
                <FileMinus2 className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:invoices.createCreditNote")}
              </Button>
            </Can>
          ) : null}
        </div>
      </div>

      {inv ? <LinkedDocumentsBar documentsLies={inv.documentsLies} /> : null}

      <Card className="border-border bg-card">
        <CardContent className="p-5 space-y-4">
          {!readOnly ? <RequiredFieldsLegend /> : null}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label required htmlFor="fa-supplier">
                {t("purchasing:common.supplier")}
              </Label>
              <select
                id="fa-supplier"
                disabled={readOnly}
                aria-required="true"
                value={fournisseurId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setFournisseurId(sid);
                  setSelectedReceiptIds([]);
                  const sup = suppliers.find((s) => s.id === sid);
                  if (sup) setVatSuspension(sup.regime_tva === "SUSPENSION");
                }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                <option value="">{t("purchasing:common.selectSupplier")}</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.raison_sociale}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label required htmlFor="fa-num-fournisseur">
                {t("purchasing:invoices.numeroFournisseur")}
              </Label>
              <Input
                id="fa-num-fournisseur"
                dir="ltr"
                disabled={readOnly}
                aria-required="true"
                value={numeroFournisseur}
                onChange={(e) => setNumeroFournisseur(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label required={hasDirectStockedLines} htmlFor="fa-warehouse">
                {t("purchasing:common.warehouse")}
              </Label>
              <select
                id="fa-warehouse"
                disabled={readOnly}
                aria-required={hasDirectStockedLines}
                value={depotId}
                onChange={(e) => setDepotId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                <option value="">{t("purchasing:common.selectWarehouse")}</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label required htmlFor="fa-date">
                {t("purchasing:invoices.dateFacture")}
              </Label>
              <Input
                id="fa-date"
                type="date"
                dir="ltr"
                disabled={readOnly}
                aria-required="true"
                value={dateFacture}
                onChange={(e) => setDateFacture(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fa-due-date">{t("purchasing:invoices.dateEcheance")}</Label>
              <Input
                id="fa-due-date"
                type="date"
                dir="ltr"
                disabled={readOnly}
                value={dateEcheance}
                onChange={(e) => setDateEcheance(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fa-notes">{t("purchasing:common.notes")}</Label>
              <Input
                id="fa-notes"
                disabled={readOnly}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-border">
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={applyStampDuty}
                onChange={(e) => setApplyStampDuty(e.target.checked)}
                className="h-4 w-4 rounded border-input"
              />
              <span>{t("purchasing:invoices.applyStampDuty")}</span>
            </label>

            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={vatSuspension}
                onChange={(e) => setVatSuspension(e.target.checked)}
                className="h-4 w-4 rounded border-input"
              />
              <span>{t("purchasing:common.vatSuspension")}</span>
            </label>
          </div>

          {vatSuspension ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label required htmlFor="fa-vat-cert">
                  {t("purchasing:common.vatSuspensionCert")}
                </Label>
                <Input
                  id="fa-vat-cert"
                  dir="ltr"
                  disabled={readOnly}
                  aria-required="true"
                  value={vatCert}
                  onChange={(e) => setVatCert(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fa-vat-poref">{t("purchasing:common.vatSuspensionPoRef")}</Label>
                <Input
                  id="fa-vat-poref"
                  dir="ltr"
                  disabled={readOnly}
                  value={vatPoRef}
                  onChange={(e) => setVatPoRef(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          {!readOnly && hasDirectStockedLines ? (
            <div className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t("purchasing:invoices.directStockWarning")}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {!readOnly && fournisseurId && billableReceipts.length > 0 ? (
        <Card className="border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {t("purchasing:invoices.selectReceiptsTitle")}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {t("purchasing:invoices.selectReceiptsHint")}
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {billableReceipts.map((br) => {
                const checked = selectedReceiptIds.includes(br.id);
                return (
                  <label
                    key={br.id}
                    className="inline-flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5 text-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedReceiptIds((prev) =>
                          e.target.checked ? [...prev, br.id] : prev.filter((x) => x !== br.id)
                        )
                      }
                      className="h-4 w-4 rounded border-input"
                    />
                    <span dir="ltr" className="font-mono text-xs tabular-nums font-medium">
                      {br.numero_br}
                    </span>
                    <span dir="ltr" className="text-xs text-muted-foreground tabular-nums">
                      ({br.date_reception} — {br.total_ttc} TND)
                    </span>
                  </label>
                );
              })}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedReceiptIds.length === 0}
              onClick={handleImportReceipts}
            >
              {t("purchasing:invoices.importReceipts")}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <PurchasingLinesEditor
        lines={lines}
        onChange={setLines}
        articles={articles}
        vatRates={vatRates}
        readOnly={readOnly}
        documentType="INVOICE"
        documentDate={dateFacture}
        supplierVatRegime={selectedSupplier?.regime_tva ?? inv?.fournisseur.regime_tva ?? "ASSUJETTI"}
        vatSuspensionApplied={vatSuspension}
        applyStampDuty={applyStampDuty}
        depotId={depotId || null}
      />
    </div>
  );
}
