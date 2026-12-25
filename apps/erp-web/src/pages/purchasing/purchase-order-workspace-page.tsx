import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Lock, PackageCheck, Save, XCircle } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  useCancelPurchaseOrderMutation,
  useClosePurchaseOrderMutation,
  useCreatePurchaseOrderMutation,
  usePurchaseOrderQuery,
  useUpdatePurchaseOrderMutation,
  useValidatePurchaseOrderMutation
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

export function PurchaseOrderWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const { t } = useTranslation(["purchasing", "common", "errors"]);
  const navigate = useNavigate();

  const poQuery = usePurchaseOrderQuery(id);
  const suppliersQuery = useSuppliersQuery({ statut: "ACTIF", limit: 100 });
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const vatQuery = useVatRatesQuery({ statut: "ACTIF" });

  const createMut = useCreatePurchaseOrderMutation();
  const updateMut = useUpdatePurchaseOrderMutation();
  const validateMut = useValidatePurchaseOrderMutation();
  const closeMut = useClosePurchaseOrderMutation();
  const cancelMut = useCancelPurchaseOrderMutation();

  const suppliers = suppliersQuery.data?.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const articles = articlesQuery.data ?? [];
  const vatRates = vatQuery.data ?? [];
  const defaultWarehouse = warehouses.find((w) => w.est_defaut) ?? warehouses[0];

  const [fournisseurId, setFournisseurId] = React.useState("");
  const [depotId, setDepotId] = React.useState("");
  const [dateCommande, setDateCommande] = React.useState(todayIso());
  const [dateLivraisonPrevue, setDateLivraisonPrevue] = React.useState("");
  const [refDevis, setRefDevis] = React.useState("");
  const [vatSuspension, setVatSuspension] = React.useState(false);
  const [vatCert, setVatCert] = React.useState("");
  const [vatPoRef, setVatPoRef] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<EditablePurchasingLine[]>([]);
  const [motifDialog, setMotifDialog] = React.useState<"close" | "cancel" | null>(null);
  const [motifText, setMotifText] = React.useState("");

  React.useEffect(() => {
    if (isNew && defaultWarehouse && !depotId) {
      setDepotId(defaultWarehouse.id);
    }
  }, [isNew, defaultWarehouse, depotId]);

  React.useEffect(() => {
    if (isNew && lines.length === 0 && vatRates.length > 0) {
      setLines([createEmptyPurchasingLine(vatRates[0]!.id)]);
    }
  }, [isNew, lines.length, vatRates]);

  React.useEffect(() => {
    const po = poQuery.data;
    if (!po) return;
    setFournisseurId(po.fournisseur_id);
    setDepotId(po.depot_id ?? "");
    setDateCommande(po.date_commande);
    setDateLivraisonPrevue(po.date_livraison_prevue ?? "");
    setRefDevis(po.reference_devis_fournisseur ?? "");
    setVatSuspension(po.vat_suspension_applied);
    setVatCert(po.vat_suspension_cert_number ?? "");
    setVatPoRef(po.vat_suspension_po_ref ?? "");
    setNotes(po.notes ?? "");
    setLines(
      po.lignes.map((l) => ({
        key: l.id,
        article_id: l.article_id ?? "",
        designation_fr: l.designation_snapshot_fr,
        unite_code: l.unite_code_snapshot,
        quantite: l.qte_commandee,
        prix_unitaire_ht: l.prix_unitaire_ht,
        taux_remise_pct: l.taux_remise_pct,
        soumis_fodec: l.soumis_fodec,
        tva_id: l.tva_id
      }))
    );
  }, [poQuery.data]);

  const po = poQuery.data;
  const readOnly = !isNew && po?.statut !== "BROUILLON";
  const selectedSupplier = suppliers.find((s) => s.id === fournisseurId);
  const canReceive =
    !isNew && (po?.statut === "VALIDE" || po?.statut === "RECUE_PARTIELLEMENT");

  const resolveError = (err: unknown) => {
    if (err instanceof ApiError) {
      const k = `errors:api.${err.code}`;
      const tr = t(k);
      return tr !== k ? tr : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const handleSave = async () => {
    if (!fournisseurId || lines.length === 0) return;
    const payload = {
      fournisseur_id: fournisseurId,
      depot_id: depotId || null,
      date_commande: dateCommande,
      date_livraison_prevue: dateLivraisonPrevue || null,
      reference_devis_fournisseur: refDevis.trim() || null,
      vat_suspension_applied: vatSuspension,
      vat_suspension_cert_number: vatCert.trim() || null,
      vat_suspension_po_ref: vatPoRef.trim() || null,
      notes: notes.trim() || null,
      ...(po ? { version_lock: po.version_lock } : {}),
      lignes: lines.map((l) => ({
        article_id: l.article_id || null,
        designation_fr: l.designation_fr.trim(),
        unite_code: l.unite_code.trim() || "U",
        qte_commandee: l.quantite,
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
        toast.success(t("purchasing:orders.toasts.created"));
        navigate(`/purchases/orders/${created.id}`, { replace: true });
      } else {
        await updateMut.mutateAsync({ id: id!, payload });
        toast.success(t("purchasing:orders.toasts.updated"));
      }
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  const handleValidate = async () => {
    if (!id) return;
    try {
      await validateMut.mutateAsync(id);
      toast.success(t("purchasing:orders.toasts.validated"));
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  const handleMotifConfirm = async () => {
    if (!id || !motifDialog || motifText.trim().length < 3) return;
    try {
      if (motifDialog === "close") {
        await closeMut.mutateAsync({ id, motif: motifText.trim() });
        toast.success(t("purchasing:orders.toasts.closed"));
      } else {
        await cancelMut.mutateAsync({ id, motif: motifText.trim() });
        toast.success(t("purchasing:orders.toasts.cancelled"));
      }
      setMotifDialog(null);
      setMotifText("");
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  if (!isNew && poQuery.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!isNew && poQuery.isError) {
    return <ErrorState onRetry={() => void poQuery.refetch()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/purchases/orders")}>
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {isNew
                  ? t("purchasing:orders.newTitle")
                  : t("purchasing:orders.editTitle", { numero: po?.numero_commande ?? "" })}
              </h1>
              {po ? (
                <Badge variant={getDocumentStatusBadgeVariant(po.statut)}>
                  {t(`common:linkedDocuments.statuses.${po.statut}`)}
                </Badge>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!readOnly ? (
            <Can permission="purchase_order:create">
              <Button
                onClick={() => void handleSave()}
                disabled={createMut.isPending || updateMut.isPending || !fournisseurId}
              >
                <Save className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:common.saveDraft")}
              </Button>
            </Can>
          ) : null}

          {!isNew && po?.statut === "BROUILLON" ? (
            <Can permission="purchase_order:validate">
              <Button
                variant="default"
                onClick={() => void handleValidate()}
                disabled={validateMut.isPending}
              >
                <CheckCircle2 className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:common.validate")}
              </Button>
            </Can>
          ) : null}

          {canReceive ? (
            <Can permission="goods_receipt:create">
              <Button
                onClick={() => navigate(`/purchases/receipts/new?fromOrderId=${po.id}`)}
              >
                <PackageCheck className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:orders.receiveAction")}
              </Button>
            </Can>
          ) : null}

          {canReceive ? (
            <Can permission="purchase_order:create">
              <Button variant="outline" onClick={() => setMotifDialog("close")}>
                <Lock className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:common.close")}
              </Button>
            </Can>
          ) : null}

          {!isNew && (po?.statut === "BROUILLON" || po?.statut === "VALIDE") ? (
            <Can permission="purchase_order:create">
              <Button variant="destructive" onClick={() => setMotifDialog("cancel")}>
                <XCircle className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:common.cancel")}
              </Button>
            </Can>
          ) : null}
        </div>
      </div>

      {po ? <LinkedDocumentsBar documentsLies={po.documentsLies} /> : null}

      <Card className="border-border bg-card">
        <CardContent className="p-5 space-y-4">
          {!readOnly ? <RequiredFieldsLegend /> : null}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label required htmlFor="po-supplier">
                {t("purchasing:common.supplier")}
              </Label>
              <select
                id="po-supplier"
                disabled={readOnly}
                aria-required="true"
                value={fournisseurId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setFournisseurId(sid);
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
              <Label htmlFor="po-warehouse">{t("purchasing:common.warehouse")}</Label>
              <select
                id="po-warehouse"
                disabled={readOnly}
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
              <Label required htmlFor="po-date">
                {t("purchasing:orders.dateCommande")}
              </Label>
              <Input
                id="po-date"
                type="date"
                dir="ltr"
                disabled={readOnly}
                aria-required="true"
                value={dateCommande}
                onChange={(e) => setDateCommande(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="po-delivery-date">{t("purchasing:orders.dateLivraisonPrevue")}</Label>
              <Input
                id="po-delivery-date"
                type="date"
                dir="ltr"
                disabled={readOnly}
                value={dateLivraisonPrevue}
                onChange={(e) => setDateLivraisonPrevue(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="po-ref-quote">{t("purchasing:orders.refDevisFournisseur")}</Label>
              <Input
                id="po-ref-quote"
                disabled={readOnly}
                value={refDevis}
                onChange={(e) => setRefDevis(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="po-notes">{t("purchasing:common.notes")}</Label>
              <Input
                id="po-notes"
                disabled={readOnly}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border">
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
            {vatSuspension ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 min-w-[280px]">
                <div className="space-y-1">
                  <Label required htmlFor="po-vat-cert">
                    {t("purchasing:common.vatSuspensionCert")}
                  </Label>
                  <Input
                    id="po-vat-cert"
                    dir="ltr"
                    disabled={readOnly}
                    aria-required="true"
                    value={vatCert}
                    onChange={(e) => setVatCert(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="po-vat-poref">{t("purchasing:common.vatSuspensionPoRef")}</Label>
                  <Input
                    id="po-vat-poref"
                    dir="ltr"
                    disabled={readOnly}
                    value={vatPoRef}
                    onChange={(e) => setVatPoRef(e.target.value)}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <PurchasingLinesEditor
        lines={lines}
        onChange={setLines}
        articles={articles}
        vatRates={vatRates}
        readOnly={readOnly}
        documentType="QUOTE"
        documentDate={dateCommande}
        supplierVatRegime={selectedSupplier?.regime_tva ?? po?.fournisseur.regime_tva ?? "ASSUJETTI"}
        vatSuspensionApplied={vatSuspension}
        applyStampDuty={false}
        depotId={depotId || null}
        quantityLabelKey="purchasing:orders.qteCommandee"
      />

      <Dialog open={motifDialog !== null} onOpenChange={(o) => !o && setMotifDialog(null)}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {motifDialog === "close"
                ? t("purchasing:common.close")
                : t("purchasing:common.cancel")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label required htmlFor="po-motif">
              {t("purchasing:common.confirmMotif")}
            </Label>
            <Input
              id="po-motif"
              aria-required="true"
              value={motifText}
              onChange={(e) => setMotifText(e.target.value)}
              placeholder={t("purchasing:common.motifPlaceholder")}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMotifDialog(null)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              variant={motifDialog === "cancel" ? "destructive" : "default"}
              disabled={motifText.trim().length < 3}
              onClick={() => void handleMotifConfirm()}
            >
              {motifDialog === "close"
                ? t("purchasing:common.close")
                : t("purchasing:common.cancel")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
