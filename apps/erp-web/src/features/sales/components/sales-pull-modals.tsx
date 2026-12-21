import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Input, Label } from "@repo/ui";
import { getApiErrorTranslationKey } from "../../../lib/api-client.js";
import { useCustomersQuery } from "../../referentials/customers-hooks.js";
import { usePaymentTermsQuery } from "../../referentials/payment-terms-hooks.js";
import { useQuotesListQuery } from "../quotes-hooks.js";
import { useConvertQuoteToOrderMutation, useOrdersListQuery } from "../orders-hooks.js";
import {
  useCreateDeliveryNoteMutation,
  useDeliveryNotesListQuery
} from "../delivery-notes-hooks.js";
import {
  useCreateInvoiceFromDeliveryNotesMutation,
  useCreateInvoiceFromOrderMutation,
  useCreateInvoiceFromQuoteMutation
} from "../invoices-hooks.js";
import {
  PullSourceLinesDialog,
  type PullSelectedLineResult,
  type PullSourceDocument
} from "./pull-source-lines-dialog.js";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function num(raw: string | undefined): number {
  const n = Number(raw ?? "0");
  return Number.isFinite(n) ? n : 0;
}

// ============================================================================
// 1. Tirage : Devis → Commande (utilisé depuis la Liste Commandes)
// ============================================================================

export function PullQuoteToOrderDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [clientFilterId, setClientFilterId] = React.useState("");
  const [referenceBcClient, setReferenceBcClient] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setSearchQuery("");
      setClientFilterId("");
      setReferenceBcClient("");
    }
  }, [open]);

  const customersQuery = useCustomersQuery({ limit: 100 });
  const quotesQuery = useQuotesListQuery(
    {
      limit: 100,
      convertiblesOnly: true,
      ...(clientFilterId ? { client_id: clientFilterId } : {}),
      ...(searchQuery.trim() ? { q: searchQuery.trim() } : {})
    },
    open
  );
  const convertMutation = useConvertQuoteToOrderMutation();

  const documents = React.useMemo<PullSourceDocument[]>(() => {
    return (quotesQuery.data?.data ?? [])
      .map((q) => ({
        id: q.id,
        number: `${q.numero_devis} (v${String(q.version_num)})`,
        clientId: q.client_id,
        clientCode: q.client?.code_client ?? "",
        clientName: q.client?.raison_sociale ?? "",
        clientMf: q.client?.matricule_fiscal ?? "",
        date: q.date_devis,
        totalTtc: q.total_ttc,
        lines: q.lignes
          .filter((l) => num(l.qte_reliquat) > 0)
          .map((l) => ({
            id: l.id,
            documentId: q.id,
            documentNumber: q.numero_devis,
            code: l.code_article_snapshot,
            designation: l.designation_snapshot_fr,
            unit: l.unite_code_snapshot,
            remainingQty: l.qte_reliquat,
            unitPriceHt: l.prix_unitaire_ht
          }))
      }))
      .filter((d) => d.lines.length > 0);
  }, [quotesQuery.data?.data]);

  const handleConfirm = async (
    selectedDocIds: string[],
    selectedLines: PullSelectedLineResult[]
  ) => {
    const quoteId = selectedDocIds[0];
    if (!quoteId) return;
    try {
      const created = await convertMutation.mutateAsync({
        quoteId,
        payload: {
          ...(referenceBcClient.trim() ? { reference_bc_client: referenceBcClient.trim() } : {}),
          lines: selectedLines.map((l) => ({
            devisLigneId: l.lineId,
            quantite: Number(l.quantite)
          }))
        }
      });
      toast.success(t("sales:orders.toasts.created", { number: created.numero_commande }));
      onOpenChange(false);
      navigate(`/sales/orders/${created.id}`);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <PullSourceLinesDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("sales:pull.quoteToOrder.title")}
      description={t("sales:pull.quoteToOrder.description")}
      mode="single"
      documents={documents}
      clients={customersQuery.data?.data ?? []}
      isLoading={quotesQuery.isLoading}
      isError={quotesQuery.isError}
      onRetry={() => void quotesQuery.refetch()}
      isSubmitting={convertMutation.isPending}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      clientFilterId={clientFilterId}
      onClientFilterIdChange={setClientFilterId}
      searchPlaceholder={t("sales:pull.searchPlaceholder")}
      emptyText={t("sales:pull.quoteToOrder.empty")}
      confirmLabel={t("sales:pull.quoteToOrder.confirm")}
      extraHeaderContent={
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3 rounded-md border border-border bg-muted/30 px-3 py-2">
          <Label htmlFor="pull-order-bc-client" className="shrink-0 text-xs font-medium">
            {t("sales:orders.header.referenceBcClient")}
          </Label>
          <Input
            id="pull-order-bc-client"
            dir="ltr"
            value={referenceBcClient}
            onChange={(e) => setReferenceBcClient(e.target.value)}
            placeholder={t("sales:orders.header.referenceBcClientPlaceholder")}
            className="h-8 max-w-xs font-mono text-xs"
          />
        </div>
      }
      onConfirm={handleConfirm}
    />
  );
}

// ============================================================================
// 2. Tirage : Commandes → BL (multi-commandes même client, depuis Liste BL)
// ============================================================================

export function PullOrdersToDeliveryNoteDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [clientFilterId, setClientFilterId] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setSearchQuery("");
      setClientFilterId("");
    }
  }, [open]);

  const customersQuery = useCustomersQuery({ limit: 100 });
  const ordersQuery = useOrdersListQuery(
    {
      limit: 100,
      ...(clientFilterId ? { client_id: clientFilterId } : {}),
      ...(searchQuery.trim() ? { q: searchQuery.trim() } : {})
    },
    open
  );
  const createBlMutation = useCreateDeliveryNoteMutation();

  const ordersById = React.useMemo(
    () => new Map((ordersQuery.data?.data ?? []).map((o) => [o.id, o])),
    [ordersQuery.data?.data]
  );

  const documents = React.useMemo<PullSourceDocument[]>(() => {
    return (ordersQuery.data?.data ?? [])
      .filter((o) => o.statut === "EN_COURS" || o.statut === "LIVREE_PARTIELLEMENT")
      .map((o) => ({
        id: o.id,
        number: o.numero_commande,
        clientId: o.client_id,
        clientCode: o.client?.code_client ?? "",
        clientName: o.client?.raison_sociale ?? "",
        clientMf: o.client?.matricule_fiscal ?? "",
        date: o.date_commande,
        referenceBcClient: o.reference_bc_client,
        totalTtc: o.total_ttc,
        lines: o.lignes
          .filter((l) => num(l.qte_reliquat) > 0)
          .map((l) => ({
            id: l.id,
            documentId: o.id,
            documentNumber: o.numero_commande,
            referenceBcClient: o.reference_bc_client,
            code: l.code_article_snapshot,
            designation: l.designation_snapshot_fr,
            unit: l.unite_code_snapshot,
            remainingQty: l.qte_reliquat,
            unitPriceHt: l.prix_unitaire_ht
          }))
      }))
      .filter((d) => d.lines.length > 0);
  }, [ordersQuery.data?.data]);

  const handleConfirm = async (
    selectedDocIds: string[],
    selectedLines: PullSelectedLineResult[]
  ) => {
    const firstOrder = ordersById.get(selectedDocIds[0] ?? "");
    if (!firstOrder) return;

    const orderLineLookup = new Map(
      selectedDocIds.flatMap((oid) => (ordersById.get(oid)?.lignes ?? []).map((l) => [l.id, l]))
    );

    try {
      const created = await createBlMutation.mutateAsync({
        client_id: firstOrder.client_id,
        date_livraison: todayIso(),
        type_document: "BON_LIVRAISON",
        adresse_livraison: firstOrder.client?.adresse ?? null,
        lignes: selectedLines.map((sel) => {
          const ol = orderLineLookup.get(sel.lineId)!;
          return {
            commande_ligne_id: ol.id,
            article_id: ol.article_id,
            designation_complementaire: ol.designation_complementaire,
            qte_livree: sel.quantite,
            prix_unitaire_ht: ol.prix_unitaire_ht,
            discount_type: ol.discount_type,
            taux_remise_pct: Number(ol.taux_remise_pct),
            remise_fixe_tnd: ol.remise_fixe_tnd,
            tva_id: ol.tva_id
          };
        })
      });
      toast.success(
        t("sales:deliveryNotes.toasts.created", { number: created.numero_bl })
      );
      onOpenChange(false);
      navigate(`/sales/delivery-notes/${created.id}`);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <PullSourceLinesDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("sales:pull.ordersToBl.title")}
      description={t("sales:pull.ordersToBl.description")}
      mode="multi"
      documents={documents}
      clients={customersQuery.data?.data ?? []}
      isLoading={ordersQuery.isLoading}
      isError={ordersQuery.isError}
      onRetry={() => void ordersQuery.refetch()}
      isSubmitting={createBlMutation.isPending}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      clientFilterId={clientFilterId}
      onClientFilterIdChange={setClientFilterId}
      searchPlaceholder={t("sales:pull.searchPlaceholder")}
      emptyText={t("sales:pull.ordersToBl.empty")}
      confirmLabel={t("sales:pull.ordersToBl.confirm")}
      onConfirm={handleConfirm}
    />
  );
}

// ============================================================================
// 3. Tirage : Devis → Facture (depuis Liste Factures)
// ============================================================================

export function PullQuoteToInvoiceDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [clientFilterId, setClientFilterId] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setSearchQuery("");
      setClientFilterId("");
    }
  }, [open]);

  const customersQuery = useCustomersQuery({ limit: 100 });
  const quotesQuery = useQuotesListQuery(
    {
      limit: 100,
      convertiblesOnly: true,
      ...(clientFilterId ? { client_id: clientFilterId } : {}),
      ...(searchQuery.trim() ? { q: searchQuery.trim() } : {})
    },
    open
  );
  const createInvoiceFromQuoteMutation = useCreateInvoiceFromQuoteMutation();

  const documents = React.useMemo<PullSourceDocument[]>(() => {
    return (quotesQuery.data?.data ?? [])
      .map((q) => ({
        id: q.id,
        number: `${q.numero_devis} (v${String(q.version_num)})`,
        clientId: q.client_id,
        clientCode: q.client?.code_client ?? "",
        clientName: q.client?.raison_sociale ?? "",
        clientMf: q.client?.matricule_fiscal ?? "",
        date: q.date_devis,
        totalTtc: q.total_ttc,
        lines: q.lignes
          .filter((l) => num(l.qte_reliquat) > 0)
          .map((l) => ({
            id: l.id,
            documentId: q.id,
            documentNumber: q.numero_devis,
            code: l.code_article_snapshot,
            designation: l.designation_snapshot_fr,
            unit: l.unite_code_snapshot,
            remainingQty: l.qte_reliquat,
            unitPriceHt: l.prix_unitaire_ht
          }))
      }))
      .filter((d) => d.lines.length > 0);
  }, [quotesQuery.data?.data]);

  const handleConfirm = async (
    selectedDocIds: string[],
    selectedLines: PullSelectedLineResult[]
  ) => {
    const quoteId = selectedDocIds[0];
    if (!quoteId) return;
    try {
      const created = await createInvoiceFromQuoteMutation.mutateAsync({
        quoteId,
        payload: {
          date_facture: todayIso(),
          lignes: selectedLines.map((l) => ({
            devis_ligne_id: l.lineId,
            quantite: l.quantite
          }))
        }
      });
      toast.success(
        t("sales:invoices.toasts.created", { reference: created.reference_facture })
      );
      onOpenChange(false);
      navigate(`/sales/invoices/${created.id}`);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <PullSourceLinesDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("sales:pull.quoteToInvoice.title")}
      description={t("sales:pull.quoteToInvoice.description")}
      mode="single"
      documents={documents}
      clients={customersQuery.data?.data ?? []}
      isLoading={quotesQuery.isLoading}
      isError={quotesQuery.isError}
      onRetry={() => void quotesQuery.refetch()}
      isSubmitting={createInvoiceFromQuoteMutation.isPending}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      clientFilterId={clientFilterId}
      onClientFilterIdChange={setClientFilterId}
      searchPlaceholder={t("sales:pull.searchPlaceholder")}
      emptyText={t("sales:pull.quoteToInvoice.empty")}
      confirmLabel={t("sales:pull.quoteToInvoice.confirm")}
      onConfirm={handleConfirm}
    />
  );
}

// ============================================================================
// 4. Tirage : Commande → Facture (depuis Liste Factures)
// ============================================================================

export function PullOrderToInvoiceDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["sales", "common", "errors"]);
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [clientFilterId, setClientFilterId] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setSearchQuery("");
      setClientFilterId("");
    }
  }, [open]);

  const customersQuery = useCustomersQuery({ limit: 100 });
  const ordersQuery = useOrdersListQuery(
    {
      limit: 100,
      ...(clientFilterId ? { client_id: clientFilterId } : {}),
      ...(searchQuery.trim() ? { q: searchQuery.trim() } : {})
    },
    open
  );
  const createInvoiceFromOrderMutation = useCreateInvoiceFromOrderMutation();

  const documents = React.useMemo<PullSourceDocument[]>(() => {
    return (ordersQuery.data?.data ?? [])
      .filter(
        (o) =>
          o.statut === "EN_COURS" ||
          o.statut === "LIVREE_PARTIELLEMENT" ||
          o.statut === "LIVREE"
      )
      .map((o) => ({
        id: o.id,
        number: o.numero_commande,
        clientId: o.client_id,
        clientCode: o.client?.code_client ?? "",
        clientName: o.client?.raison_sociale ?? "",
        clientMf: o.client?.matricule_fiscal ?? "",
        date: o.date_commande,
        referenceBcClient: o.reference_bc_client,
        totalTtc: o.total_ttc,
        lines: o.lignes
          .map((l) => {
            const rem = Math.max(
              0,
              num(l.qte_commandee) - num(l.qte_facturee) - num(l.qte_soldee)
            );
            return {
              id: l.id,
              documentId: o.id,
              documentNumber: o.numero_commande,
              referenceBcClient: o.reference_bc_client,
              code: l.code_article_snapshot,
              designation: l.designation_snapshot_fr,
              unit: l.unite_code_snapshot,
              remainingQty: rem.toFixed(3),
              unitPriceHt: l.prix_unitaire_ht
            };
          })
          .filter((l) => num(l.remainingQty) > 0)
      }))
      .filter((d) => d.lines.length > 0);
  }, [ordersQuery.data?.data]);

  const handleConfirm = async (
    selectedDocIds: string[],
    selectedLines: PullSelectedLineResult[]
  ) => {
    const orderId = selectedDocIds[0];
    if (!orderId) return;
    try {
      const created = await createInvoiceFromOrderMutation.mutateAsync({
        orderId,
        payload: {
          date_facture: todayIso(),
          lignes: selectedLines.map((l) => ({
            commande_ligne_id: l.lineId,
            quantite: l.quantite
          }))
        }
      });
      toast.success(
        t("sales:invoices.toasts.created", { reference: created.reference_facture })
      );
      onOpenChange(false);
      navigate(`/sales/invoices/${created.id}`);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <PullSourceLinesDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("sales:pull.orderToInvoice.title")}
      description={t("sales:pull.orderToInvoice.description")}
      mode="single"
      documents={documents}
      clients={customersQuery.data?.data ?? []}
      isLoading={ordersQuery.isLoading}
      isError={ordersQuery.isError}
      onRetry={() => void ordersQuery.refetch()}
      isSubmitting={createInvoiceFromOrderMutation.isPending}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      clientFilterId={clientFilterId}
      onClientFilterIdChange={setClientFilterId}
      searchPlaceholder={t("sales:pull.searchPlaceholder")}
      emptyText={t("sales:pull.orderToInvoice.empty")}
      confirmLabel={t("sales:pull.orderToInvoice.confirm")}
      onConfirm={handleConfirm}
    />
  );
}

// ============================================================================
// 5. Tirage : 1..N BL → Facture (multi-BL même client, depuis Liste Factures)
// ============================================================================

export function PullDeliveryNotesToInvoiceDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation(["sales", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [clientFilterId, setClientFilterId] = React.useState("");
  const [modalitePaiementId, setModalitePaiementId] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setSearchQuery("");
      setClientFilterId("");
      setModalitePaiementId("");
    }
  }, [open]);

  const customersQuery = useCustomersQuery({ limit: 100 });
  const paymentTermsQuery = usePaymentTermsQuery({ statut: "ACTIF" });
  const blsQuery = useDeliveryNotesListQuery(
    {
      limit: 100,
      nonFacturesUniquement: true,
      ...(clientFilterId ? { clientId: clientFilterId } : {}),
      ...(searchQuery.trim() ? { q: searchQuery.trim() } : {})
    },
    open
  );
  const createInvoiceFromBlsMutation = useCreateInvoiceFromDeliveryNotesMutation();

  const documents = React.useMemo<PullSourceDocument[]>(() => {
    return (blsQuery.data?.data ?? [])
      .filter((bl) => bl.statut === "VALIDE" || bl.statut === "FACTURE_PARTIELLEMENT")
      .map((bl) => ({
        id: bl.id,
        number: bl.numero_bl,
        clientId: bl.client_id,
        clientCode: bl.client?.code_client ?? "",
        clientName: bl.client?.raison_sociale ?? "",
        clientMf: bl.client?.matricule_fiscal ?? "",
        date: bl.date_livraison,
        referenceBcClient: bl.commande?.reference_bc_client ?? null,
        totalTtc: bl.montant_ttc,
        lines: bl.lignes
          .filter((l) => num(l.qte_restante_a_facturer) > 0)
          .map((l) => ({
            id: l.id,
            documentId: bl.id,
            documentNumber: bl.numero_bl,
            code: l.code_article_snapshot,
            designation: l.designation_snapshot_fr,
            unit: l.unite_code_snapshot,
            remainingQty: l.qte_restante_a_facturer,
            unitPriceHt: l.prix_unitaire_ht
          }))
      }))
      .filter((d) => d.lines.length > 0);
  }, [blsQuery.data?.data]);

  const handleConfirm = async (
    selectedDocIds: string[],
    selectedLines: PullSelectedLineResult[]
  ) => {
    if (selectedDocIds.length === 0) return;
    try {
      const created = await createInvoiceFromBlsMutation.mutateAsync({
        deliveryNoteIds: selectedDocIds,
        dateFacture: todayIso(),
        ...(modalitePaiementId ? { modalitePaiementId } : {}),
        lignes: selectedLines.map((l) => ({
          bl_ligne_id: l.lineId,
          quantite: l.quantite
        }))
      });
      toast.success(
        t("sales:invoices.toasts.created", { reference: created.reference_facture })
      );
      onOpenChange(false);
      navigate(`/sales/invoices/${created.id}`);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  return (
    <PullSourceLinesDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("sales:pull.blsToInvoice.title")}
      description={t("sales:pull.blsToInvoice.description")}
      mode="multi"
      documents={documents}
      clients={customersQuery.data?.data ?? []}
      isLoading={blsQuery.isLoading}
      isError={blsQuery.isError}
      onRetry={() => void blsQuery.refetch()}
      isSubmitting={createInvoiceFromBlsMutation.isPending}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      clientFilterId={clientFilterId}
      onClientFilterIdChange={setClientFilterId}
      searchPlaceholder={t("sales:pull.searchPlaceholder")}
      emptyText={t("sales:pull.blsToInvoice.empty")}
      confirmLabel={t("sales:pull.blsToInvoice.confirm")}
      extraHeaderContent={
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3 rounded-md border border-border bg-muted/30 px-3 py-2">
          <Label htmlFor="pull-bls-payment-term" className="shrink-0 text-xs font-medium">
            {t("sales:quotes.header.paymentTerm")}
          </Label>
          <select
            id="pull-bls-payment-term"
            value={modalitePaiementId}
            onChange={(e) => setModalitePaiementId(e.target.value)}
            className="flex h-8 max-w-xs w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="">{t("sales:quotes.header.selectPaymentTerm")}</option>
            {(paymentTermsQuery.data ?? []).map((pt) => (
              <option key={pt.id} value={pt.id}>
                {pt.code} — {isAr && pt.libelle_ar ? pt.libelle_ar : pt.libelle_fr}
              </option>
            ))}
          </select>
        </div>
      }
      onConfirm={handleConfirm}
    />
  );
}
