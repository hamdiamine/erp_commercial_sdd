import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { halfUpDiv } from "@repo/fiscal-tn";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  FileCheck2,
  FileText,
  Sparkles,
  Unlink2
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  Switch,
  Textarea
} from "@repo/ui";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { useCustomersQuery } from "../../features/referentials/customers-hooks.js";
import { useGeneralParametersQuery } from "../../features/referentials/parameters-hooks.js";
import { useInvoiceDetailQuery } from "../../features/sales/invoices-hooks.js";
import {
  openPaymentReceiptPdf,
  useAllocatePayment,
  useCancelPayment,
  useCreatePayment,
  useCustomerUnpaidInvoices,
  useDeallocatePayment,
  usePayment,
  useTreasuryAccounts,
  useUpdateWithholdingCertificate
} from "../../features/treasury/treasury-hooks.js";
import type {
  CustomerPaymentAllocationDto,
  PaymentMethod,
  WithholdingTaxBase
} from "../../features/treasury/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

function parseTndToMillimes(raw: string): bigint {
  const cleaned = raw.replace(",", ".").trim();
  if (!cleaned || !/^\d+(\.\d{0,3})?$/.test(cleaned)) return 0n;
  const [i = "0", f = ""] = cleaned.split(".");
  return BigInt(i) * 1000n + BigInt(f.padEnd(3, "0").slice(0, 3));
}

function millimesToTnd(m: bigint): string {
  const neg = m < 0n;
  const abs = neg ? -m : m;
  return `${neg ? "-" : ""}${(abs / 1000n).toString()}.${(abs % 1000n).toString().padStart(3, "0")}`;
}

function parsePctToBps(raw: string): bigint {
  const cleaned = raw.replace(",", ".").trim();
  if (!cleaned || !/^\d{1,3}(\.\d{0,2})?$/.test(cleaned)) return 0n;
  const [i = "0", f = ""] = cleaned.split(".");
  return BigInt(i) * 100n + BigInt(f.padEnd(2, "0").slice(0, 2));
}

const MODES: PaymentMethod[] = ["ESPECES", "VIREMENT", "CHEQUE", "EFFET_TRAITE"];

export function PaymentWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const prefillInvoiceId = searchParams.get("invoiceId") ?? undefined;
  const isNew = !id;

  const { t, i18n } = useTranslation(["payments", "common", "errors"]);
  const navigate = useNavigate();
  const lang = i18n.language === "ar" ? "ar" : "fr";

  const paymentQuery = usePayment(id);
  const prefillInvoiceQuery = useInvoiceDetailQuery(isNew ? prefillInvoiceId : undefined, Boolean(isNew && prefillInvoiceId));
  const customersQuery = useCustomersQuery({ limit: 100 });
  const accountsQuery = useTreasuryAccounts({ statut: "ACTIF" });
  const parametersQuery = useGeneralParametersQuery({});

  // Creation form state
  const [clientId, setClientId] = React.useState("");
  const [dateReglement, setDateReglement] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [modeReglement, setModeReglement] = React.useState<PaymentMethod>("ESPECES");
  const [compteId, setCompteId] = React.useState("");
  const [referencePiece, setReferencePiece] = React.useState("");
  const [banqueEmettrice, setBanqueEmettrice] = React.useState("");
  const [tireur, setTireur] = React.useState("");
  const [dateEcheancePiece, setDateEcheancePiece] = React.useState("");
  const [notes, setNotes] = React.useState("");

  // Amounts & RS state
  const [montantEncaisse, setMontantEncaisse] = React.useState("");
  const [applyRs, setApplyRs] = React.useState(false);
  const [tauxRsPct, setTauxRsPct] = React.useState("1.00");
  const [assietteType, setAssietteType] = React.useState<WithholdingTaxBase>("TTC");
  const [montantAssiette, setMontantAssiette] = React.useState("");
  const [certReceived, setCertReceived] = React.useState(false);
  const [certNum, setCertNum] = React.useState("");
  const [certDate, setCertDate] = React.useState(() => new Date().toISOString().slice(0, 10));

  // Allocations map: invoiceId -> amount string
  const [allocationsMap, setAllocationsMap] = React.useState<Record<string, string>>({});
  const prefilledRef = React.useRef(false);

  // Detail dialogs
  const [certDialogOpen, setCertDialogOpen] = React.useState(false);
  const [detailCertNum, setDetailCertNum] = React.useState("");
  const [detailCertDate, setDetailCertDate] = React.useState(() => new Date().toISOString().slice(0, 10));

  const [deallocTarget, setDeallocTarget] = React.useState<CustomerPaymentAllocationDto | null>(null);
  const [deallocMotif, setDeallocMotif] = React.useState("");

  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);
  const [cancelMotif, setCancelMotif] = React.useState("");

  const activeClientId = isNew ? clientId : paymentQuery.data?.client_id;
  const unpaidQuery = useCustomerUnpaidInvoices(activeClientId || undefined);

  const createMutation = useCreatePayment();
  const allocateMutation = useAllocatePayment();
  const deallocateMutation = useDeallocatePayment();
  const certMutation = useUpdateWithholdingCertificate();
  const cancelMutation = useCancelPayment();

  // Runtime parameters (cash ceiling)
  const runtimeParams = React.useMemo(() => {
    const items = parametersQuery.data ?? [];
    const get = (code: string) => items.find((p) => p.code === code);
    const limitVal = get("PLAFOND_PAIEMENT_ESPECES_TND")?.valeur_numerique ?? "5000.000";
    const modeVal = get("PLAFOND_PAIEMENT_ESPECES_MODE")?.valeur_string === "BLOCAGE" ? "BLOCAGE" : "ALERTE";
    const defaultRs = get("RS_TAUX_DEFAUT_PCT")?.valeur_numerique
      ? Number(get("RS_TAUX_DEFAUT_PCT")!.valeur_numerique).toFixed(2)
      : "1.00";
    return { limitVal, modeVal, defaultRs };
  }, [parametersQuery.data]);

  // Prefill client from ?invoiceId=...
  React.useEffect(() => {
    if (!isNew || !prefillInvoiceQuery.data || clientId) return;
    const inv = prefillInvoiceQuery.data;
    setClientId(inv.client_id);
    setTireur(inv.client_snapshot?.raison_sociale ?? "");
  }, [isNew, prefillInvoiceQuery.data, clientId]);

  // Prefill invoice amount, mode and RS once unpaid invoices load
  React.useEffect(() => {
    if (!isNew || prefilledRef.current || !prefillInvoiceId || !unpaidQuery.data) return;
    const target = unpaidQuery.data.invoices.find((i) => i.id === prefillInvoiceId);
    if (!target) return;
    prefilledRef.current = true;
    const relMillimes = parseTndToMillimes(target.reliquat_tnd);
    if (target.modalite_paiement?.mode_reglement) {
      setModeReglement(target.modalite_paiement.mode_reglement);
    }
    const rsRateStr = target.modalite_paiement?.taux_rs_defaut ?? "0.00";
    const rsBps = parsePctToBps(rsRateStr);
    if (rsBps > 0n) {
      const rsMillimes = halfUpDiv(relMillimes * rsBps, 10_000n);
      const netEnc = relMillimes > rsMillimes ? relMillimes - rsMillimes : relMillimes;
      setApplyRs(true);
      setTauxRsPct(Number(rsRateStr).toFixed(2));
      setMontantAssiette(target.reliquat_tnd);
      setMontantEncaisse(millimesToTnd(netEnc));
    } else {
      setApplyRs(false);
      setMontantEncaisse(target.reliquat_tnd);
    }
    setAllocationsMap({ [target.id]: target.reliquat_tnd });
  }, [isNew, prefillInvoiceId, unpaidQuery.data]);

  // Auto-select first matching treasury account when mode changes
  const filteredAccounts = React.useMemo(() => {
    const all = accountsQuery.data?.data ?? [];
    if (modeReglement === "ESPECES") return all.filter((a) => a.type_compte === "CAISSE");
    if (modeReglement === "VIREMENT") return all.filter((a) => a.type_compte === "BANQUE");
    return [];
  }, [accountsQuery.data, modeReglement]);

  React.useEffect(() => {
    if (!isNew) return;
    if (modeReglement === "ESPECES" || modeReglement === "VIREMENT") {
      if (!filteredAccounts.some((a) => a.id === compteId)) {
        setCompteId(filteredAccounts[0]?.id ?? "");
      }
    } else {
      setCompteId("");
    }
  }, [isNew, modeReglement, filteredAccounts, compteId]);

  // Exact BigInt live calculations
  const encaisseMillimes = parseTndToMillimes(montantEncaisse);
  const rsMillimes = React.useMemo(() => {
    if (!applyRs) return 0n;
    const assiette = parseTndToMillimes(montantAssiette || montantEncaisse);
    const bps = parsePctToBps(tauxRsPct);
    if (assiette <= 0n || bps <= 0n) return 0n;
    return halfUpDiv(assiette * bps, 10_000n);
  }, [applyRs, montantAssiette, montantEncaisse, tauxRsPct]);

  const totalAvailableMillimes = isNew
    ? encaisseMillimes + rsMillimes
    : parseTndToMillimes(paymentQuery.data?.solde_non_lettre_tnd ?? "0.000");

  const totalAllocatedMillimes = React.useMemo(() => {
    return Object.values(allocationsMap).reduce((sum, v) => sum + parseTndToMillimes(v), 0n);
  }, [allocationsMap]);

  const remainingUnallocatedMillimes =
    totalAvailableMillimes > totalAllocatedMillimes
      ? totalAvailableMillimes - totalAllocatedMillimes
      : 0n;

  const cashLimitMillimes = parseTndToMillimes(runtimeParams.limitVal);
  const isCashOverLimit =
    isNew &&
    modeReglement === "ESPECES" &&
    cashLimitMillimes > 0n &&
    encaisseMillimes > cashLimitMillimes;
  const isCashBlocked = isCashOverLimit && runtimeParams.modeVal === "BLOCAGE";

  const handleAutoFifo = () => {
    const openInvoices = unpaidQuery.data?.invoices ?? [];
    let budget = totalAvailableMillimes;
    const next: Record<string, string> = {};
    for (const inv of openInvoices) {
      if (budget <= 0n) break;
      const rel = parseTndToMillimes(inv.reliquat_tnd);
      if (rel <= 0n) continue;
      const take = budget < rel ? budget : rel;
      next[inv.id] = millimesToTnd(take);
      budget -= take;
    }
    setAllocationsMap(next);
  };

  const handleToggleInvoice = (invoiceId: string, reliquatTnd: string, checked: boolean) => {
    setAllocationsMap((prev) => {
      const next = { ...prev };
      if (!checked) {
        delete next[invoiceId];
        return next;
      }
      const currentSum = Object.values(prev).reduce((s, v) => s + parseTndToMillimes(v), 0n);
      const avail = totalAvailableMillimes > currentSum ? totalAvailableMillimes - currentSum : 0n;
      const rel = parseTndToMillimes(reliquatTnd);
      const take = avail > 0n ? (avail < rel ? avail : rel) : rel;
      next[invoiceId] = millimesToTnd(take);
      return next;
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCashBlocked) return;

    const allocEntries = Object.entries(allocationsMap)
      .map(([facture_id, val]) => ({
        facture_id,
        millimes: parseTndToMillimes(val)
      }))
      .filter((a) => a.millimes > 0n)
      .map((a) => ({
        facture_id: a.facture_id,
        montant_impute_tnd: millimesToTnd(a.millimes)
      }));

    try {
      const created = await createMutation.mutateAsync({
        client_id: clientId,
        date_reglement: dateReglement,
        mode_reglement: modeReglement,
        compte_tresorerie_id:
          modeReglement === "ESPECES" || modeReglement === "VIREMENT" ? compteId || null : null,
        montant_encaisse_tnd: millimesToTnd(encaisseMillimes),
        reference_piece: referencePiece.trim() || null,
        banque_emettrice: banqueEmettrice.trim() || null,
        tireur: tireur.trim() || null,
        date_echeance_piece: dateEcheancePiece || null,
        notes: notes.trim() || null,
        withholding_tax:
          applyRs && rsMillimes > 0n
            ? {
                taux_rs_pct: Number(tauxRsPct.replace(",", ".")).toFixed(2),
                assiette_type: assietteType,
                montant_assiette_tnd: millimesToTnd(
                  parseTndToMillimes(montantAssiette || montantEncaisse)
                ),
                montant_rs_tnd: millimesToTnd(rsMillimes),
                numero_certificat_rs: certReceived ? certNum.trim() || null : null,
                date_certificat_rs: certReceived ? certDate || null : null
              }
            : null,
        allocations: allocEntries
      });
      toast.success(t("payments:workspace.toasts.created"));
      navigate(`/treasury/payments/${created.id}`, { replace: true });
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  const handleAllocateAdvance = async () => {
    if (!id) return;
    const allocEntries = Object.entries(allocationsMap)
      .map(([facture_id, val]) => ({
        facture_id,
        millimes: parseTndToMillimes(val)
      }))
      .filter((a) => a.millimes > 0n)
      .map((a) => ({
        facture_id: a.facture_id,
        montant_impute_tnd: millimesToTnd(a.millimes)
      }));
    if (allocEntries.length === 0) return;

    try {
      await allocateMutation.mutateAsync({ paymentId: id, allocations: allocEntries });
      toast.success(t("payments:workspace.toasts.allocated"));
      setAllocationsMap({});
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  const handleDeallocateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !deallocTarget) return;
    try {
      await deallocateMutation.mutateAsync({
        paymentId: id,
        allocationId: deallocTarget.id,
        motif: deallocMotif.trim()
      });
      toast.success(t("payments:workspace.toasts.deallocated"));
      setDeallocTarget(null);
      setDeallocMotif("");
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  const handleDetailCertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await certMutation.mutateAsync({
        paymentId: id,
        numero_certificat_rs: detailCertNum.trim(),
        date_certificat_rs: detailCertDate
      });
      toast.success(t("payments:workspace.toasts.certUpdated"));
      setCertDialogOpen(false);
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await cancelMutation.mutateAsync({ paymentId: id, motif: cancelMotif.trim() });
      toast.success(t("payments:workspace.toasts.cancelled"));
      setCancelDialogOpen(false);
      setCancelMotif("");
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  if (!isNew && paymentQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isNew && (paymentQuery.isError || !paymentQuery.data)) {
    return <ErrorState onRetry={() => void paymentQuery.refetch()} />;
  }

  const payment = paymentQuery.data;
  const openInvoices = unpaidQuery.data?.invoices ?? [];
  const needAccount = modeReglement === "ESPECES" || modeReglement === "VIREMENT";
  const needRefPiece = modeReglement !== "ESPECES";
  const needBankEmitter = modeReglement === "CHEQUE" || modeReglement === "EFFET_TRAITE";
  const needDueDate = modeReglement === "EFFET_TRAITE";

  return (
    <div className="space-y-6">
      {/* Topbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/treasury/payments")}>
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-foreground">
              {isNew
                ? t("payments:workspace.newTitle")
                : t("payments:workspace.detailTitle", { number: payment?.numero_reglement })}
            </h1>
            {!isNew && payment && (
              <div className="mt-1 flex items-center gap-2">
                <Badge variant={payment.statut === "ENCAISSE" ? "default" : "outline"}>
                  {t(`payments:statuses.${payment.statut}`)}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {t(`payments:modes.${payment.mode_reglement}`)}
                </span>
              </div>
            )}
          </div>
        </div>

        {!isNew && payment && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => void openPaymentReceiptPdf(payment.id, lang)}>
              <FileText className="me-2 h-4 w-4" />
              {t("payments:actions.receiptPdf")}
            </Button>
            {payment.withholding_tax?.statut_certificat === "EN_ATTENTE" && (
              <Can permission="payment:create">
                <Button variant="outline" onClick={() => setCertDialogOpen(true)}>
                  <FileCheck2 className="me-2 h-4 w-4" />
                  {t("payments:actions.rsCertificate")}
                </Button>
              </Can>
            )}
            {(payment.statut === "EN_PORTEFEUILLE" ||
              (payment.statut === "ENCAISSE" &&
                (payment.mode_reglement === "ESPECES" ||
                  payment.mode_reglement === "VIREMENT"))) && (
              <Can permission="payment:cancel">
                <Button variant="destructive" onClick={() => setCancelDialogOpen(true)}>
                  <Ban className="me-2 h-4 w-4" />
                  {t("payments:actions.cancel")}
                </Button>
              </Can>
            )}
          </div>
        )}
      </div>

      {/* CREATION MODE */}
      {isNew && (
        <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-6">
          <RequiredFieldsLegend />

          {/* Header 2-col Card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("payments:workspace.customerSection")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pay-client" required>
                    {t("payments:workspace.customer")}
                  </Label>
                  <select
                    id="pay-client"
                    aria-required="true"
                    required
                    value={clientId}
                    onChange={(e) => {
                      const v = e.target.value;
                      setClientId(v);
                      setAllocationsMap({});
                      const c = customersQuery.data?.data.find((x) => x.id === v);
                      if (c) setTireur(c.raison_sociale);
                    }}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">{t("payments:workspace.selectCustomer")}</option>
                    {(customersQuery.data?.data ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.raison_sociale} ({c.code_client})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pay-date" required>
                    {t("payments:workspace.dateReglement")}
                  </Label>
                  <Input
                    id="pay-date"
                    type="date"
                    dir="ltr"
                    value={dateReglement}
                    onChange={(e) => setDateReglement(e.target.value)}
                    required
                    aria-required="true"
                  />
                </div>
              </div>

              {/* Customer context bar */}
              {unpaidQuery.data && (
                <div className="grid gap-3 rounded-md border border-border bg-muted/30 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-muted-foreground">
                      {t("payments:workspace.customerContext.creditUsed")}
                    </span>
                    <div dir="ltr" className="font-semibold tabular-nums">
                      {unpaidQuery.data.customer.encours_consomme_tnd} /{" "}
                      {unpaidQuery.data.customer.encours_autorise_tnd} TND
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      {t("payments:workspace.customerContext.unpaidTotal")}
                    </span>
                    <div dir="ltr" className="font-semibold tabular-nums">
                      {unpaidQuery.data.total_unpaid_tnd} TND
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      {t("payments:workspace.customerContext.overdueTotal")}
                    </span>
                    <div dir="ltr" className="font-semibold tabular-nums text-destructive">
                      {unpaidQuery.data.total_overdue_tnd} TND
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      {t("payments:workspace.customerContext.advancesAvailable")}
                    </span>
                    <div dir="ltr" className="font-semibold tabular-nums text-primary">
                      {unpaidQuery.data.total_advances_tnd} TND
                    </div>
                  </div>
                </div>
              )}

              {/* Segmented Mode Selector */}
              <div className="space-y-1.5">
                <Label required>{t("payments:workspace.modeReglement")}</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {MODES.map((m) => (
                    <Button
                      key={m}
                      type="button"
                      variant={modeReglement === m ? "default" : "outline"}
                      onClick={() => setModeReglement(m)}
                      className="w-full"
                    >
                      {t(`payments:modes.${m}`)}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Conditional fields */}
              <div className="grid gap-4 md:grid-cols-2">
                {needAccount && (
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-account" required={needAccount}>
                      {t("payments:workspace.treasuryAccount")}
                    </Label>
                    <select
                      id="pay-account"
                      aria-required={needAccount}
                      required={needAccount}
                      value={compteId}
                      onChange={(e) => setCompteId(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">{t("payments:workspace.selectAccount")}</option>
                      {filteredAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.libelle_fr} ({a.solde_courant_tnd} TND)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {needRefPiece && (
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-ref" required={needRefPiece}>
                      {t("payments:workspace.referencePiece")}
                    </Label>
                    <Input
                      id="pay-ref"
                      dir="ltr"
                      value={referencePiece}
                      onChange={(e) => setReferencePiece(e.target.value)}
                      required={needRefPiece}
                      aria-required={needRefPiece}
                    />
                  </div>
                )}

                {needBankEmitter && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="pay-bank" required={needBankEmitter}>
                        {t("payments:workspace.banqueEmettrice")}
                      </Label>
                      <Input
                        id="pay-bank"
                        value={banqueEmettrice}
                        onChange={(e) => setBanqueEmettrice(e.target.value)}
                        required={needBankEmitter}
                        aria-required={needBankEmitter}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pay-tireur">{t("payments:workspace.tireur")}</Label>
                      <Input
                        id="pay-tireur"
                        value={tireur}
                        onChange={(e) => setTireur(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pay-due" required={needDueDate}>
                        {t("payments:workspace.dateEcheancePiece")}
                      </Label>
                      <Input
                        id="pay-due"
                        type="date"
                        dir="ltr"
                        value={dateEcheancePiece}
                        onChange={(e) => setDateEcheancePiece(e.target.value)}
                        required={needDueDate}
                        aria-required={needDueDate}
                      />
                    </div>
                  </>
                )}
              </div>

              {isCashOverLimit && (
                <div
                  className={`flex items-center gap-2 rounded-md border p-3 text-sm ${
                    isCashBlocked
                      ? "border-destructive bg-destructive/10 text-destructive"
                      : "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {isCashBlocked
                      ? t("payments:workspace.cashLimitBlocked", { limit: runtimeParams.limitVal })
                      : t("payments:workspace.cashLimitAlert", { limit: runtimeParams.limitVal })}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Amounts & RS Calculator */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("payments:workspace.amountsSection")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pay-amount" required>
                    {t("payments:workspace.montantEncaisse")}
                  </Label>
                  <Input
                    id="pay-amount"
                    dir="ltr"
                    className="text-lg font-semibold tabular-nums"
                    placeholder="0.000"
                    value={montantEncaisse}
                    onChange={(e) => setMontantEncaisse(e.target.value)}
                    required
                    aria-required="true"
                  />
                </div>
                <div className="flex items-center justify-between rounded-md border border-border p-3">
                  <Label htmlFor="pay-apply-rs">{t("payments:workspace.applyRs")}</Label>
                  <Switch
                    id="pay-apply-rs"
                    checked={applyRs}
                    onCheckedChange={(checked) => {
                      setApplyRs(checked);
                      if (checked && !montantAssiette) {
                        setMontantAssiette(montantEncaisse);
                      }
                    }}
                  />
                </div>
              </div>

              {applyRs && (
                <div className="space-y-4 rounded-md border border-border bg-muted/30 p-4">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="rs-rate" required={applyRs}>
                        {t("payments:workspace.tauxRsPct")}
                      </Label>
                      <Input
                        id="rs-rate"
                        dir="ltr"
                        className="tabular-nums"
                        value={tauxRsPct}
                        onChange={(e) => setTauxRsPct(e.target.value)}
                        required={applyRs}
                        aria-required={applyRs}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="rs-base">{t("payments:workspace.assietteType")}</Label>
                      <select
                        id="rs-base"
                        value={assietteType}
                        onChange={(e) => setAssietteType(e.target.value as WithholdingTaxBase)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="TTC">TTC</option>
                        <option value="HT">HT</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="rs-assiette" required={applyRs}>
                        {t("payments:workspace.montantAssiette")}
                      </Label>
                      <Input
                        id="rs-assiette"
                        dir="ltr"
                        className="tabular-nums"
                        value={montantAssiette}
                        onChange={(e) => setMontantAssiette(e.target.value)}
                        required={applyRs}
                        aria-required={applyRs}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="rs-cert-received"
                      checked={certReceived}
                      onCheckedChange={(v) => setCertReceived(Boolean(v))}
                    />
                    <Label htmlFor="rs-cert-received">
                      {t("payments:workspace.certAlreadyReceived")}
                    </Label>
                  </div>

                  {certReceived && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="rs-cert-num" required={certReceived}>
                          {t("payments:workspace.numeroCertificatRs")}
                        </Label>
                        <Input
                          id="rs-cert-num"
                          dir="ltr"
                          value={certNum}
                          onChange={(e) => setCertNum(e.target.value)}
                          required={certReceived}
                          aria-required={certReceived}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="rs-cert-date" required={certReceived}>
                          {t("payments:workspace.dateCertificatRs")}
                        </Label>
                        <Input
                          id="rs-cert-date"
                          type="date"
                          dir="ltr"
                          value={certDate}
                          onChange={(e) => setCertDate(e.target.value)}
                          required={certReceived}
                          aria-required={certReceived}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Live Summary Banner */}
              <div className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-5">
                <div>
                  <div className="text-xs text-muted-foreground">
                    {t("payments:workspace.summary.collected")}
                  </div>
                  <div dir="ltr" className="text-base font-semibold tabular-nums">
                    {millimesToTnd(encaisseMillimes)} TND
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    {t("payments:workspace.summary.rs")}
                  </div>
                  <div dir="ltr" className="text-base font-semibold tabular-nums">
                    {millimesToTnd(rsMillimes)} TND
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    {t("payments:workspace.summary.available")}
                  </div>
                  <div dir="ltr" className="text-lg font-bold tabular-nums text-primary">
                    {millimesToTnd(totalAvailableMillimes)} TND
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    {t("payments:workspace.summary.allocated")}
                  </div>
                  <div dir="ltr" className="text-base font-semibold tabular-nums text-emerald-600">
                    {millimesToTnd(totalAllocatedMillimes)} TND
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    {t("payments:workspace.summary.unallocated")}
                  </div>
                  <div dir="ltr" className="text-base font-semibold tabular-nums">
                    {millimesToTnd(remainingUnallocatedMillimes)} TND
                  </div>
                </div>
              </div>

              {totalAvailableMillimes > 0n && remainingUnallocatedMillimes > 0n && (
                <p className="text-xs text-muted-foreground">
                  {t("payments:workspace.advanceNotice")}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Open Invoices Allocation Grid */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">{t("payments:workspace.invoicesSection")}</CardTitle>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={openInvoices.length === 0 || totalAvailableMillimes <= 0n}
                  onClick={handleAutoFifo}
                >
                  <Sparkles className="me-1.5 h-3.5 w-3.5" />
                  {t("payments:actions.autoFifo")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setAllocationsMap({})}
                >
                  {t("payments:actions.clearAllocations")}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {!clientId ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {t("payments:workspace.selectCustomerFirst")}
                </p>
              ) : unpaidQuery.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : openInvoices.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {t("payments:workspace.noOpenInvoices")}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="w-10 px-3 py-2" />
                        <th className="px-3 py-2 text-start">
                          {t("payments:workspace.invoiceCols.reference")}
                        </th>
                        <th className="px-3 py-2 text-start">
                          {t("payments:workspace.invoiceCols.dueDate")}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {t("payments:workspace.invoiceCols.totalTtc")}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {t("payments:workspace.invoiceCols.reliquat")}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {t("payments:workspace.invoiceCols.allocate")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {openInvoices.map((inv) => {
                        const val = allocationsMap[inv.id] ?? "";
                        const checked = parseTndToMillimes(val) > 0n;
                        return (
                          <tr key={inv.id} className={checked ? "bg-primary/5" : ""}>
                            <td className="px-3 py-2">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(c) =>
                                  handleToggleInvoice(inv.id, inv.reliquat_tnd, Boolean(c))
                                }
                              />
                            </td>
                            <td className="px-3 py-2 font-mono font-medium">
                              <span dir="ltr" className="tabular-nums">
                                {inv.reference_facture}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <span dir="ltr" className="tabular-nums">
                                {inv.date_echeance}
                              </span>
                              {inv.echue && (
                                <Badge variant="danger" className="ms-2 text-[10px]">
                                  {t("payments:workspace.overdueBadge", { days: inv.jours_retard })}
                                </Badge>
                              )}
                            </td>
                            <td className="px-3 py-2 text-end">
                              <span dir="ltr" className="tabular-nums">
                                {inv.net_a_payer_ttc}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-end font-semibold">
                              <span dir="ltr" className="tabular-nums">
                                {inv.reliquat_tnd}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-end">
                              <Input
                                dir="ltr"
                                className="ms-auto h-8 w-36 text-end tabular-nums"
                                placeholder="0.000"
                                value={val}
                                onChange={(e) =>
                                  setAllocationsMap((prev) => ({
                                    ...prev,
                                    [inv.id]: e.target.value
                                  }))
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-1.5">
            <Label htmlFor="pay-notes">{t("payments:workspace.notes")}</Label>
            <Textarea
              id="pay-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/treasury/payments")}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={
                createMutation.isPending ||
                isCashBlocked ||
                !clientId ||
                encaisseMillimes <= 0n ||
                totalAllocatedMillimes > totalAvailableMillimes
              }
            >
              <CheckCircle2 className="me-2 h-4 w-4" />
              {createMutation.isPending
                ? t("common:actions.saving")
                : t("payments:actions.recordPayment")}
            </Button>
          </div>
        </form>
      )}

      {/* DETAIL MODE */}
      {!isNew && payment && (
        <div className="space-y-6">
          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">
                  {t("payments:workspace.summary.collected")}
                </div>
                <div dir="ltr" className="mt-1 text-xl font-bold tabular-nums">
                  {payment.montant_encaisse_tnd} TND
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">
                  {t("payments:workspace.summary.rs")}
                </div>
                <div dir="ltr" className="mt-1 text-xl font-bold tabular-nums">
                  {payment.montant_rs_tnd} TND
                </div>
                {payment.withholding_tax && (
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t(`payments:certStatuses.${payment.withholding_tax.statut_certificat}`)}
                    {payment.withholding_tax.numero_certificat_rs
                      ? ` (${payment.withholding_tax.numero_certificat_rs})`
                      : ""}
                  </div>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">
                  {t("payments:workspace.summary.allocated")}
                </div>
                <div dir="ltr" className="mt-1 text-xl font-bold tabular-nums text-emerald-600">
                  {payment.montant_lettre_tnd} TND
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">
                  {t("payments:workspace.summary.unallocated")}
                </div>
                <div dir="ltr" className="mt-1 text-xl font-bold tabular-nums text-primary">
                  {payment.solde_non_lettre_tnd} TND
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Existing Allocations */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t("payments:workspace.allocationsHistory")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {payment.allocations.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  {t("payments:workspace.noAllocations")}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-start">
                          {t("payments:workspace.invoiceCols.reference")}
                        </th>
                        <th className="px-3 py-2 text-start">
                          {t("payments:workspace.invoiceCols.date")}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {t("payments:workspace.invoiceCols.allocate")}
                        </th>
                        <th className="px-3 py-2 text-start">{t("payments:list.table.status")}</th>
                        <th className="px-3 py-2 text-end">{t("common:actions.actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {payment.allocations.map((al) => (
                        <tr key={al.id}>
                          <td className="px-3 py-2 font-mono">
                            <span dir="ltr">{al.facture_reference}</span>
                          </td>
                          <td className="px-3 py-2">
                            <span dir="ltr" className="tabular-nums">
                              {al.facture_date}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-end font-semibold">
                            <span dir="ltr" className="tabular-nums">
                              {al.montant_impute_tnd} TND
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <Badge variant={al.statut === "ACTIF" ? "default" : "secondary"}>
                              {al.statut === "ACTIF"
                                ? t("payments:statuses.ENCAISSE")
                                : t("payments:workspace.cancelledAllocation")}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-end">
                            {al.statut === "ACTIF" &&
                              payment.statut !== "ANNULE" &&
                              payment.statut !== "IMPAYE" && (
                                <Can permission="payment:allocate">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-destructive"
                                    onClick={() => {
                                      setDeallocTarget(al);
                                      setDeallocMotif("");
                                    }}
                                  >
                                    <Unlink2 className="me-1 h-3.5 w-3.5" />
                                    {t("payments:actions.deallocate")}
                                  </Button>
                                </Can>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Allocate remaining advance balance */}
          {Number(payment.solde_non_lettre_tnd) > 0 &&
            payment.statut !== "ANNULE" &&
            payment.statut !== "IMPAYE" && (
              <Can permission="payment:allocate">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-base">
                      {t("payments:actions.allocateAdvance")} (
                      <span dir="ltr" className="tabular-nums">
                        {payment.solde_non_lettre_tnd} TND
                      </span>
                      )
                    </CardTitle>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={openInvoices.length === 0}
                      onClick={handleAutoFifo}
                    >
                      <Sparkles className="me-1.5 h-3.5 w-3.5" />
                      {t("payments:actions.autoFifo")}
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {openInvoices.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {t("payments:workspace.noOpenInvoices")}
                      </p>
                    ) : (
                      <>
                        <div className="overflow-x-auto rounded-md border border-border">
                          <table className="w-full text-sm">
                            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                              <tr>
                                <th className="w-10 px-3 py-2" />
                                <th className="px-3 py-2 text-start">
                                  {t("payments:workspace.invoiceCols.reference")}
                                </th>
                                <th className="px-3 py-2 text-end">
                                  {t("payments:workspace.invoiceCols.reliquat")}
                                </th>
                                <th className="px-3 py-2 text-end">
                                  {t("payments:workspace.invoiceCols.allocate")}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {openInvoices.map((inv) => {
                                const val = allocationsMap[inv.id] ?? "";
                                const checked = parseTndToMillimes(val) > 0n;
                                return (
                                  <tr key={inv.id}>
                                    <td className="px-3 py-2">
                                      <Checkbox
                                        checked={checked}
                                        onCheckedChange={(c) =>
                                          handleToggleInvoice(inv.id, inv.reliquat_tnd, Boolean(c))
                                        }
                                      />
                                    </td>
                                    <td className="px-3 py-2 font-mono">
                                      <span dir="ltr">{inv.reference_facture}</span>
                                    </td>
                                    <td className="px-3 py-2 text-end">
                                      <span dir="ltr" className="tabular-nums">
                                        {inv.reliquat_tnd}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2 text-end">
                                      <Input
                                        dir="ltr"
                                        className="ms-auto h-8 w-36 text-end tabular-nums"
                                        placeholder="0.000"
                                        value={val}
                                        onChange={(e) =>
                                          setAllocationsMap((prev) => ({
                                            ...prev,
                                            [inv.id]: e.target.value
                                          }))
                                        }
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <div className="flex justify-end">
                          <Button
                            disabled={
                              allocateMutation.isPending ||
                              totalAllocatedMillimes <= 0n ||
                              totalAllocatedMillimes > totalAvailableMillimes
                            }
                            onClick={() => void handleAllocateAdvance()}
                          >
                            {t("payments:actions.allocateAdvance")}
                          </Button>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </Can>
            )}
        </div>
      )}

      {/* Detail Dialogs */}
      <Dialog open={certDialogOpen} onOpenChange={setCertDialogOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>{t("payments:dialogs.certTitle")}</DialogTitle>
            <DialogDescription>{t("payments:dialogs.certDescription")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleDetailCertSubmit(e)} className="space-y-4">
            <RequiredFieldsLegend />
            <div className="space-y-1.5">
              <Label htmlFor="det-cert-num" required>
                {t("payments:workspace.numeroCertificatRs")}
              </Label>
              <Input
                id="det-cert-num"
                dir="ltr"
                value={detailCertNum}
                onChange={(e) => setDetailCertNum(e.target.value)}
                required
                aria-required="true"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="det-cert-date" required>
                {t("payments:workspace.dateCertificatRs")}
              </Label>
              <Input
                id="det-cert-date"
                type="date"
                dir="ltr"
                value={detailCertDate}
                onChange={(e) => setDetailCertDate(e.target.value)}
                required
                aria-required="true"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCertDialogOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={certMutation.isPending}>
                {t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deallocTarget)} onOpenChange={(o) => !o && setDeallocTarget(null)}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {t("payments:dialogs.deallocateTitle", {
                invoice: deallocTarget?.facture_reference ?? ""
              })}
            </DialogTitle>
            <DialogDescription>{t("payments:dialogs.deallocateDescription")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleDeallocateSubmit(e)} className="space-y-4">
            <RequiredFieldsLegend />
            <div className="space-y-1.5">
              <Label htmlFor="dealloc-motif" required>
                {t("payments:dialogs.motifLabel")}
              </Label>
              <Textarea
                id="dealloc-motif"
                value={deallocMotif}
                onChange={(e) => setDeallocMotif(e.target.value)}
                placeholder={t("payments:dialogs.motifPlaceholder")}
                minLength={10}
                required
                aria-required="true"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDeallocTarget(null)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={deallocateMutation.isPending || deallocMotif.trim().length < 10}
              >
                {t("payments:actions.deallocate")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {t("payments:dialogs.cancelTitle", { number: payment?.numero_reglement ?? "" })}
            </DialogTitle>
            <DialogDescription>{t("payments:dialogs.cancelDescription")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCancelSubmit(e)} className="space-y-4">
            <RequiredFieldsLegend />
            <div className="space-y-1.5">
              <Label htmlFor="det-cancel-motif" required>
                {t("payments:dialogs.motifLabel")}
              </Label>
              <Textarea
                id="det-cancel-motif"
                value={cancelMotif}
                onChange={(e) => setCancelMotif(e.target.value)}
                placeholder={t("payments:dialogs.motifPlaceholder")}
                minLength={10}
                required
                aria-required="true"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCancelDialogOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={cancelMutation.isPending || cancelMotif.trim().length < 10}
              >
                {t("payments:actions.cancel")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
