import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Receipt, Save, XCircle } from "lucide-react";
import { Badge, Button, Card, CardContent, Input, Label, Skeleton } from "@repo/ui";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { useSuppliersQuery, useWarehousesQuery } from "../../features/inventory/hooks.js";
import {
  useCancelGoodsReceiptMutation,
  useCreateGoodsReceiptMutation,
  useGoodsReceiptQuery,
  usePurchaseOrderQuery,
  useUpdateGoodsReceiptMutation,
  useValidateGoodsReceiptMutation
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

export function GoodsReceiptWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const fromOrderId = searchParams.get("fromOrderId") ?? undefined;
  const isNew = !id;
  const { t } = useTranslation(["purchasing", "common", "errors"]);
  const navigate = useNavigate();

  const brQuery = useGoodsReceiptQuery(id);
  const sourceOrderQuery = usePurchaseOrderQuery(isNew ? fromOrderId : undefined);
  const suppliersQuery = useSuppliersQuery({ statut: "ACTIF", limit: 100 });
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const vatQuery = useVatRatesQuery({ statut: "ACTIF" });

  const createMut = useCreateGoodsReceiptMutation();
  const updateMut = useUpdateGoodsReceiptMutation();
  const validateMut = useValidateGoodsReceiptMutation();
  const cancelMut = useCancelGoodsReceiptMutation();

  const suppliers = suppliersQuery.data?.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const articles = articlesQuery.data ?? [];
  const vatRates = vatQuery.data ?? [];
  const defaultWarehouse = warehouses.find((w) => w.est_defaut) ?? warehouses[0];

  const [fournisseurId, setFournisseurId] = React.useState("");
  const [commandeId, setCommandeId] = React.useState<string | null>(fromOrderId ?? null);
  const [depotId, setDepotId] = React.useState("");
  const [dateReception, setDateReception] = React.useState(todayIso());
  const [refBl, setRefBl] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<EditablePurchasingLine[]>([]);
  const [prefilledFromPo, setPrefilledFromPo] = React.useState(false);

  React.useEffect(() => {
    if (isNew && defaultWarehouse && !depotId) {
      setDepotId(defaultWarehouse.id);
    }
  }, [isNew, defaultWarehouse, depotId]);

  // Pre-fill from PO remaining quantities
  React.useEffect(() => {
    const po = sourceOrderQuery.data;
    if (!isNew || !po || prefilledFromPo) return;
    setFournisseurId(po.fournisseur_id);
    setCommandeId(po.id);
    if (po.depot_id) setDepotId(po.depot_id);
    const remainingLines = po.lignes
      .filter((l) => Number(l.qte_restante_a_recevoir) > 0)
      .map((l) => ({
        key: l.id,
        commande_ligne_id: l.id,
        article_id: l.article_id ?? "",
        designation_fr: l.designation_snapshot_fr,
        unite_code: l.unite_code_snapshot,
        quantite: l.qte_restante_a_recevoir,
        prix_unitaire_ht: l.prix_unitaire_ht,
        taux_remise_pct: l.taux_remise_pct,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }));
    setLines(remainingLines);
    setPrefilledFromPo(true);
  }, [isNew, sourceOrderQuery.data, prefilledFromPo]);

  React.useEffect(() => {
    if (isNew && !fromOrderId && lines.length === 0 && vatRates.length > 0) {
      setLines([createEmptyPurchasingLine(vatRates[0]!.id)]);
    }
  }, [isNew, fromOrderId, lines.length, vatRates]);

  React.useEffect(() => {
    const br = brQuery.data;
    if (!br) return;
    setFournisseurId(br.fournisseur_id);
    setCommandeId(br.commande_id);
    setDepotId(br.depot_id);
    setDateReception(br.date_reception);
    setRefBl(br.reference_bl_fournisseur ?? "");
    setNotes(br.notes ?? "");
    setLines(
      br.lignes.map((l) => ({
        key: l.id,
        commande_ligne_id: l.commande_ligne_id,
        article_id: l.article_id ?? "",
        designation_fr: l.designation_snapshot_fr,
        unite_code: l.unite_code_snapshot,
        quantite: l.qte_recue,
        prix_unitaire_ht: l.prix_unitaire_ht,
        taux_remise_pct: l.taux_remise_pct,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }))
    );
  }, [brQuery.data]);

  const br = brQuery.data;
  const readOnly = !isNew && br?.statut !== "BROUILLON";
  const selectedSupplier = suppliers.find((s) => s.id === fournisseurId);
  const canInvoice =
    !isNew && (br?.statut === "VALIDE" || br?.statut === "FACTURE_PARTIELLEMENT");

  const resolveError = (err: unknown) => {
    if (err instanceof ApiError) {
      const k = `errors:api.${err.code}`;
      const tr = t(k);
      return tr !== k ? tr : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const handleSave = async () => {
    if (!fournisseurId || !depotId || lines.length === 0) return;
    const payload = {
      fournisseur_id: fournisseurId,
      commande_id: commandeId,
      depot_id: depotId,
      date_reception: dateReception,
      reference_bl_fournisseur: refBl.trim() || null,
      notes: notes.trim() || null,
      ...(br ? { version_lock: br.version_lock } : {}),
      lignes: lines.map((l) => ({
        commande_ligne_id: l.commande_ligne_id ?? null,
        article_id: l.article_id || null,
        designation_fr: l.designation_fr.trim(),
        unite_code: l.unite_code.trim() || "U",
        qte_recue: l.quantite,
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
        toast.success(t("purchasing:receipts.toasts.created"));
        navigate(`/purchases/receipts/${created.id}`, { replace: true });
      } else {
        await updateMut.mutateAsync({ id: id!, payload });
        toast.success(t("purchasing:receipts.toasts.updated"));
      }
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  const handleValidate = async () => {
    if (!id) return;
    try {
      await validateMut.mutateAsync(id);
      toast.success(t("purchasing:receipts.toasts.validated"));
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  const handleCancel = async () => {
    if (!id) return;
    try {
      await cancelMut.mutateAsync(id);
      toast.success(t("purchasing:receipts.toasts.cancelled"));
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  if (!isNew && brQuery.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!isNew && brQuery.isError) {
    return <ErrorState onRetry={() => void brQuery.refetch()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/purchases/receipts")}>
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {isNew
                  ? t("purchasing:receipts.newTitle")
                  : t("purchasing:receipts.editTitle", { numero: br?.numero_br ?? "" })}
              </h1>
              {br ? (
                <Badge variant={getDocumentStatusBadgeVariant(br.statut)}>
                  {t(`common:linkedDocuments.statuses.${br.statut}`)}
                </Badge>
              ) : null}
              {br?.stock_mouvement_genere ? (
                <Badge variant="success">{t("purchasing:common.stockGenerated")}</Badge>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!readOnly ? (
            <Can permission="goods_receipt:create">
              <Button
                onClick={() => void handleSave()}
                disabled={createMut.isPending || updateMut.isPending || !fournisseurId || !depotId}
              >
                <Save className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:common.saveDraft")}
              </Button>
            </Can>
          ) : null}

          {!isNew && br?.statut === "BROUILLON" ? (
            <>
              <Can permission="goods_receipt:validate">
                <Button onClick={() => void handleValidate()} disabled={validateMut.isPending}>
                  <CheckCircle2 className="h-4 w-4 me-1.5" aria-hidden="true" />
                  {t("purchasing:common.validate")}
                </Button>
              </Can>
              <Can permission="goods_receipt:create">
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

          {canInvoice ? (
            <Can permission="supplier_invoice:create">
              <Button
                onClick={() =>
                  navigate(
                    `/purchases/invoices/new?fromReceiptId=${br.id}&supplierId=${br.fournisseur_id}`
                  )
                }
              >
                <Receipt className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:receipts.invoiceAction")}
              </Button>
            </Can>
          ) : null}
        </div>
      </div>

      {br ? <LinkedDocumentsBar documentsLies={br.documentsLies} /> : null}

      <Card className="border-border bg-card">
        <CardContent className="p-5 space-y-4">
          {!readOnly ? <RequiredFieldsLegend /> : null}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label required htmlFor="br-supplier">
                {t("purchasing:common.supplier")}
              </Label>
              <select
                id="br-supplier"
                disabled={readOnly || Boolean(commandeId)}
                aria-required="true"
                value={fournisseurId}
                onChange={(e) => setFournisseurId(e.target.value)}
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
              <Label required htmlFor="br-warehouse">
                {t("purchasing:common.warehouse")}
              </Label>
              <select
                id="br-warehouse"
                disabled={readOnly}
                aria-required="true"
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
              <Label required htmlFor="br-date">
                {t("purchasing:receipts.dateReception")}
              </Label>
              <Input
                id="br-date"
                type="date"
                dir="ltr"
                disabled={readOnly}
                aria-required="true"
                value={dateReception}
                onChange={(e) => setDateReception(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="br-ref-bl">{t("purchasing:receipts.refBlFournisseur")}</Label>
              <Input
                id="br-ref-bl"
                dir="ltr"
                disabled={readOnly}
                value={refBl}
                onChange={(e) => setRefBl(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="br-notes">{t("purchasing:common.notes")}</Label>
              <Input
                id="br-notes"
                disabled={readOnly}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <PurchasingLinesEditor
        lines={lines}
        onChange={setLines}
        articles={articles}
        vatRates={vatRates}
        readOnly={readOnly}
        documentType="DELIVERY_NOTE"
        documentDate={dateReception}
        supplierVatRegime={selectedSupplier?.regime_tva ?? br?.fournisseur.regime_tva ?? "ASSUJETTI"}
        vatSuspensionApplied={br?.vat_suspension_applied ?? false}
        applyStampDuty={false}
        depotId={depotId || null}
        quantityLabelKey="purchasing:receipts.qteRecue"
      />
    </div>
  );
}
