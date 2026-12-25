import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Save, XCircle } from "lucide-react";
import { Badge, Button, Card, CardContent, Input, Label, Skeleton } from "@repo/ui";
import { LinkedDocumentsBar } from "../../components/document-links/linked-documents-bar.js";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { useSuppliersQuery, useWarehousesQuery } from "../../features/inventory/hooks.js";
import {
  useCancelSupplierCreditNoteMutation,
  useCreateSupplierCreditNoteMutation,
  useSupplierCreditNoteQuery,
  useSupplierInvoiceQuery,
  useUpdateSupplierCreditNoteMutation,
  useValidateSupplierCreditNoteMutation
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

export function SupplierCreditNoteWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const fromInvoiceId = searchParams.get("fromInvoiceId") ?? undefined;
  const isNew = !id;
  const { t } = useTranslation(["purchasing", "common", "errors"]);
  const navigate = useNavigate();

  const cnQuery = useSupplierCreditNoteQuery(id);
  const originInvoiceQuery = useSupplierInvoiceQuery(isNew ? fromInvoiceId : undefined);
  const suppliersQuery = useSuppliersQuery({ statut: "ACTIF", limit: 100 });
  const warehousesQuery = useWarehousesQuery({ statut: "ACTIF" });
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const vatQuery = useVatRatesQuery({ statut: "ACTIF" });

  const createMut = useCreateSupplierCreditNoteMutation();
  const updateMut = useUpdateSupplierCreditNoteMutation();
  const validateMut = useValidateSupplierCreditNoteMutation();
  const cancelMut = useCancelSupplierCreditNoteMutation();

  const suppliers = suppliersQuery.data?.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const articles = articlesQuery.data ?? [];
  const vatRates = vatQuery.data ?? [];
  const defaultWarehouse = warehouses.find((w) => w.est_defaut) ?? warehouses[0];

  const [fournisseurId, setFournisseurId] = React.useState("");
  const [factureOrigineId, setFactureOrigineId] = React.useState<string | null>(
    fromInvoiceId ?? null
  );
  const [numeroAvoirFournisseur, setNumeroAvoirFournisseur] = React.useState("");
  const [dateAvoir, setDateAvoir] = React.useState(todayIso());
  const [motif, setMotif] = React.useState("");
  const [retourStock, setRetourStock] = React.useState(false);
  const [depotId, setDepotId] = React.useState("");
  const [rembourserTimbre, setRembourserTimbre] = React.useState(false);
  const [lines, setLines] = React.useState<EditablePurchasingLine[]>([]);
  const [prefilledFromInv, setPrefilledFromInv] = React.useState(false);

  React.useEffect(() => {
    const inv = originInvoiceQuery.data;
    if (!isNew || !inv || prefilledFromInv) return;
    setFournisseurId(inv.fournisseur_id);
    setFactureOrigineId(inv.id);
    if (inv.depot_id) setDepotId(inv.depot_id);
    setLines(
      inv.lignes.map((l) => ({
        key: l.id,
        facture_ligne_id: l.id,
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
    setPrefilledFromInv(true);
  }, [isNew, originInvoiceQuery.data, prefilledFromInv]);

  React.useEffect(() => {
    if (isNew && !fromInvoiceId && lines.length === 0 && vatRates.length > 0) {
      setLines([createEmptyPurchasingLine(vatRates[0]!.id)]);
    }
  }, [isNew, fromInvoiceId, lines.length, vatRates]);

  React.useEffect(() => {
    const cn = cnQuery.data;
    if (!cn) return;
    setFournisseurId(cn.fournisseur_id);
    setFactureOrigineId(cn.facture_origine_id);
    setNumeroAvoirFournisseur(cn.numero_avoir_fournisseur ?? "");
    setDateAvoir(cn.date_avoir);
    setMotif(cn.motif);
    setRetourStock(cn.retour_stock);
    setDepotId(cn.depot_id ?? "");
    setRembourserTimbre(cn.rembourser_timbre);
    setLines(
      cn.lignes.map((l) => ({
        key: l.id,
        facture_ligne_id: l.facture_ligne_id,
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
  }, [cnQuery.data]);

  const cn = cnQuery.data;
  const readOnly = !isNew && cn?.statut !== "BROUILLON";
  const selectedSupplier = suppliers.find((s) => s.id === fournisseurId);

  const resolveError = (err: unknown) => {
    if (err instanceof ApiError) {
      const k = `errors:api.${err.code}`;
      const tr = t(k);
      return tr !== k ? tr : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const handleSave = async () => {
    if (!fournisseurId || motif.trim().length < 3 || lines.length === 0) return;
    if (retourStock && !depotId) return;

    const payload = {
      fournisseur_id: fournisseurId,
      facture_origine_id: factureOrigineId,
      numero_avoir_fournisseur: numeroAvoirFournisseur.trim() || null,
      date_avoir: dateAvoir,
      motif: motif.trim(),
      retour_stock: retourStock,
      depot_id: retourStock ? depotId : null,
      rembourser_timbre: rembourserTimbre,
      ...(cn ? { version_lock: cn.version_lock } : {}),
      lignes: lines.map((l) => ({
        facture_ligne_id: l.facture_ligne_id ?? null,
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
        toast.success(t("purchasing:creditNotes.toasts.created"));
        navigate(`/purchases/credit-notes/${created.id}`, { replace: true });
      } else {
        await updateMut.mutateAsync({ id: id!, payload });
        toast.success(t("purchasing:creditNotes.toasts.updated"));
      }
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  const handleValidate = async () => {
    if (!id) return;
    try {
      const res = await validateMut.mutateAsync(id);
      if (res.warnings.length > 0) {
        toast.warning(
          t("purchasing:creditNotes.negativeStockWarning", {
            stock: res.warnings[0]?.stock_apres ?? ""
          })
        );
      } else {
        toast.success(t("purchasing:creditNotes.toasts.validated"));
      }
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  const handleCancel = async () => {
    if (!id) return;
    try {
      await cancelMut.mutateAsync(id);
      toast.success(t("purchasing:creditNotes.toasts.cancelled"));
    } catch (err) {
      toast.error(resolveError(err));
    }
  };

  if (!isNew && cnQuery.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!isNew && cnQuery.isError) {
    return <ErrorState onRetry={() => void cnQuery.refetch()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/purchases/credit-notes")}>
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {isNew
                  ? t("purchasing:creditNotes.newTitle")
                  : t("purchasing:creditNotes.editTitle", { numero: cn?.numero_interne ?? "" })}
              </h1>
              {cn ? (
                <Badge variant={getDocumentStatusBadgeVariant(cn.statut)}>
                  {t(`common:linkedDocuments.statuses.${cn.statut}`)}
                </Badge>
              ) : null}
              {cn?.stock_mouvement_genere ? (
                <Badge variant="warning">{t("purchasing:common.stockReturned")}</Badge>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!readOnly ? (
            <Can permission="supplier_credit_note:create">
              <Button
                onClick={() => void handleSave()}
                disabled={
                  createMut.isPending ||
                  updateMut.isPending ||
                  !fournisseurId ||
                  motif.trim().length < 3 ||
                  (retourStock && !depotId)
                }
              >
                <Save className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t("purchasing:common.saveDraft")}
              </Button>
            </Can>
          ) : null}

          {!isNew && cn?.statut === "BROUILLON" ? (
            <>
              <Can permission="supplier_credit_note:validate">
                <Button onClick={() => void handleValidate()} disabled={validateMut.isPending}>
                  <CheckCircle2 className="h-4 w-4 me-1.5" aria-hidden="true" />
                  {t("purchasing:common.validate")}
                </Button>
              </Can>
              <Can permission="supplier_credit_note:create">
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
        </div>
      </div>

      {cn ? <LinkedDocumentsBar documentsLies={cn.documentsLies} /> : null}

      <Card className="border-border bg-card">
        <CardContent className="p-5 space-y-4">
          {!readOnly ? <RequiredFieldsLegend /> : null}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label required htmlFor="avf-supplier">
                {t("purchasing:common.supplier")}
              </Label>
              <select
                id="avf-supplier"
                disabled={readOnly || Boolean(factureOrigineId)}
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
              <Label htmlFor="avf-num-fournisseur">
                {t("purchasing:creditNotes.numeroFournisseur")}
              </Label>
              <Input
                id="avf-num-fournisseur"
                dir="ltr"
                disabled={readOnly}
                value={numeroAvoirFournisseur}
                onChange={(e) => setNumeroAvoirFournisseur(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label required htmlFor="avf-date">
                {t("purchasing:creditNotes.dateAvoir")}
              </Label>
              <Input
                id="avf-date"
                type="date"
                dir="ltr"
                disabled={readOnly}
                aria-required="true"
                value={dateAvoir}
                onChange={(e) => setDateAvoir(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label required htmlFor="avf-motif">
                {t("purchasing:creditNotes.motif")}
              </Label>
              <Input
                id="avf-motif"
                disabled={readOnly}
                aria-required="true"
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                placeholder={t("purchasing:common.motifPlaceholder")}
              />
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-border">
            <div className="flex flex-wrap items-center gap-6">
              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={retourStock}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRetourStock(checked);
                    if (checked && !depotId && defaultWarehouse) {
                      setDepotId(defaultWarehouse.id);
                    }
                  }}
                  className="h-4 w-4 rounded border-input"
                />
                <span>{t("purchasing:creditNotes.retourStock")}</span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={rembourserTimbre}
                  onChange={(e) => setRembourserTimbre(e.target.checked)}
                  className="h-4 w-4 rounded border-input"
                />
                <span>{t("purchasing:creditNotes.refundStampDuty")}</span>
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("purchasing:creditNotes.retourStockHint")}
            </p>

            {retourStock ? (
              <div className="max-w-sm space-y-1.5">
                <Label required htmlFor="avf-warehouse">
                  {t("purchasing:common.warehouse")}
                </Label>
                <select
                  id="avf-warehouse"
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
        documentType="CREDIT_NOTE"
        documentDate={dateAvoir}
        supplierVatRegime={selectedSupplier?.regime_tva ?? cn?.fournisseur.regime_tva ?? "ASSUJETTI"}
        vatSuspensionApplied={cn?.vat_suspension_applied ?? false}
        applyStampDuty={rembourserTimbre}
        depotId={depotId || null}
      />
    </div>
  );
}
