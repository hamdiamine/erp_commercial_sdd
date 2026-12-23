import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Edit3,
  History,
  Plus,
  Power,
  Search,
  Wallet
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Switch
} from "@repo/ui";
import { ErrorState, EmptyState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import {
  useCreateTreasuryAccount,
  useTreasuryAccountMovements,
  useTreasuryAccounts,
  useUpdateTreasuryAccount,
  useUpdateTreasuryAccountStatus
} from "../../features/treasury/treasury-hooks.js";
import type {
  ActiveStatus,
  TreasuryAccountDto,
  TreasuryAccountType
} from "../../features/treasury/types.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

function normalizeTndInput(raw: string): string {
  const cleaned = raw.replace(",", ".").trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return "0.000";
  return num.toFixed(3);
}

export function TreasuryAccountsPage() {
  const { t, i18n } = useTranslation(["treasury", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get("selectedId");
  const lastDeepLinkedIdRef = React.useRef<string | null>(null);

  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<TreasuryAccountType | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = React.useState<ActiveStatus | "ALL">("ALL");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TreasuryAccountDto | null>(null);
  const [movementsAccount, setMovementsAccount] = React.useState<TreasuryAccountDto | null>(null);
  const [movementsPage, setMovementsPage] = React.useState(1);

  // Form state
  const [code, setCode] = React.useState("");
  const [libelleFr, setLibelleFr] = React.useState("");
  const [libelleAr, setLibelleAr] = React.useState("");
  const [typeCompte, setTypeCompte] = React.useState<TreasuryAccountType>("CAISSE");
  const [soldeInitial, setSoldeInitial] = React.useState("0.000");
  const [banqueNom, setBanqueNom] = React.useState("");
  const [ribIban, setRibIban] = React.useState("");
  const [agence, setAgence] = React.useState("");
  const [sessionRequired, setSessionRequired] = React.useState(false);

  const accountsQuery = useTreasuryAccounts({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(typeFilter !== "ALL" ? { type_compte: typeFilter } : {}),
    ...(statusFilter !== "ALL" ? { statut: statusFilter } : {})
  });

  const movementsQuery = useTreasuryAccountMovements(movementsAccount?.id ?? null, movementsPage, 20);
  const createMutation = useCreateTreasuryAccount();
  const updateMutation = useUpdateTreasuryAccount();
  const statusMutation = useUpdateTreasuryAccountStatus();

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setLibelleFr("");
    setLibelleAr("");
    setTypeCompte("CAISSE");
    setSoldeInitial("0.000");
    setBanqueNom("");
    setRibIban("");
    setAgence("");
    setSessionRequired(false);
    setFormOpen(true);
  };

  const openEdit = (acc: TreasuryAccountDto) => {
    setEditing(acc);
    setCode(acc.code);
    setLibelleFr(acc.libelle_fr);
    setLibelleAr(acc.libelle_ar ?? "");
    setTypeCompte(acc.type_compte);
    setSoldeInitial(acc.solde_initial_tnd);
    setBanqueNom(acc.banque_nom ?? "");
    setRibIban(acc.rib_iban ?? "");
    setAgence(acc.agence ?? "");
    setSessionRequired(acc.gestion_session_requise);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isBank = typeCompte === "BANQUE";
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          body: {
            code: code.trim(),
            libelle_fr: libelleFr.trim(),
            libelle_ar: libelleAr.trim() || null,
            type_compte: typeCompte,
            banque_nom: isBank ? banqueNom.trim() : null,
            rib_iban: isBank ? ribIban.trim() : null,
            agence: isBank ? agence.trim() || null : null,
            solde_initial_tnd: normalizeTndInput(soldeInitial),
            gestion_session_requise: isBank ? false : sessionRequired,
            version_lock: editing.version_lock
          }
        });
      } else {
        await createMutation.mutateAsync({
          code: code.trim(),
          libelle_fr: libelleFr.trim(),
          libelle_ar: libelleAr.trim() || null,
          type_compte: typeCompte,
          banque_nom: isBank ? banqueNom.trim() : null,
          rib_iban: isBank ? ribIban.trim() : null,
          agence: isBank ? agence.trim() || null : null,
          solde_initial_tnd: normalizeTndInput(soldeInitial),
          gestion_session_requise: isBank ? false : sessionRequired
        });
      }
      toast.success(t("treasury:accounts.form.saveSuccess"));
      setFormOpen(false);
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  const handleToggleStatus = async (acc: TreasuryAccountDto) => {
    const nextStatus: ActiveStatus = acc.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMutation.mutateAsync({
        id: acc.id,
        statut: nextStatus,
        version_lock: acc.version_lock
      });
      toast.success(t("treasury:accounts.form.statusSuccess"));
    } catch (err) {
      toast.error(t(getApiErrorTranslationKey(err)));
    }
  };

  const kpis = accountsQuery.data?.kpis;
  const rows = React.useMemo(() => accountsQuery.data?.data ?? [], [accountsQuery.data?.data]);

  React.useEffect(() => {
    if (!selectedId) {
      lastDeepLinkedIdRef.current = null;
      return;
    }
    if (lastDeepLinkedIdRef.current === selectedId) {
      return;
    }
    const found = rows.find((acc) => acc.id === selectedId);
    if (found) {
      lastDeepLinkedIdRef.current = selectedId;
      setMovementsPage(1);
      setMovementsAccount(found);
    }
  }, [selectedId, rows]);

  const handleMovementsOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) {
        setMovementsAccount(null);
        if (searchParams.has("selectedId")) {
          const next = new URLSearchParams(searchParams);
          next.delete("selectedId");
          setSearchParams(next, { replace: true });
        }
      }
    },
    [searchParams, setSearchParams]
  );
  const isBankForm = typeCompte === "BANQUE";
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("treasury:accounts.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("treasury:accounts.subtitle")}</p>
        </div>
        <Can permission="treasury:accounts_manage">
          <Button onClick={openCreate}>
            <Plus className="me-2 h-4 w-4" />
            {t("treasury:accounts.newAccount")}
          </Button>
        </Can>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t("treasury:accounts.kpis.totalCash")}
              </p>
              <p dir="ltr" className="text-2xl font-bold tabular-nums text-foreground">
                {kpis ? `${kpis.total_caisses_tnd} TND` : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("treasury:accounts.kpis.accountsCount", { count: kpis?.count_caisses ?? 0 })}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t("treasury:accounts.kpis.totalBanks")}
              </p>
              <p dir="ltr" className="text-2xl font-bold tabular-nums text-foreground">
                {kpis ? `${kpis.total_banques_tnd} TND` : "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("treasury:accounts.kpis.accountsCount", { count: kpis?.count_banques ?? 0 })}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Building2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t("treasury:accounts.kpis.totalTreasury")}
              </p>
              <p dir="ltr" className="text-2xl font-bold tabular-nums text-primary">
                {kpis ? `${kpis.total_tresorerie_tnd} TND` : "—"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("treasury:accounts.filters.searchPlaceholder")}
            className="ps-9"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as TreasuryAccountType | "ALL")}
          className="flex h-10 w-[180px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="ALL">{t("treasury:accounts.filters.allTypes")}</option>
          <option value="CAISSE">{t("treasury:accounts.types.CAISSE")}</option>
          <option value="BANQUE">{t("treasury:accounts.types.BANQUE")}</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as ActiveStatus | "ALL")}
          className="flex h-10 w-[180px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="ALL">{t("treasury:accounts.filters.allStatuses")}</option>
          <option value="ACTIF">{t("treasury:accounts.statuses.ACTIF")}</option>
          <option value="INACTIF">{t("treasury:accounts.statuses.INACTIF")}</option>
        </select>
      </div>

      {/* Table / States */}
      {accountsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : accountsQuery.isError ? (
        <ErrorState onRetry={() => void accountsQuery.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t("treasury:accounts.empty.title")}
          description={t("treasury:accounts.empty.description")}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-start">{t("treasury:accounts.table.code")}</th>
                <th className="px-4 py-3 text-start">{t("treasury:accounts.table.label")}</th>
                <th className="px-4 py-3 text-start">{t("treasury:accounts.table.type")}</th>
                <th className="px-4 py-3 text-start">{t("treasury:accounts.table.bankRib")}</th>
                <th className="px-4 py-3 text-end">{t("treasury:accounts.table.currentBalance")}</th>
                <th className="px-4 py-3 text-start">{t("treasury:accounts.table.status")}</th>
                <th className="px-4 py-3 text-end">{t("treasury:accounts.table.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((acc) => (
                <tr key={acc.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono font-medium text-foreground">
                    <span dir="ltr" className="tabular-nums">
                      {acc.code}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">
                      {isAr && acc.libelle_ar ? acc.libelle_ar : acc.libelle_fr}
                    </div>
                    {acc.gestion_session_requise && (
                      <Badge variant="outline" className="mt-1 text-[11px]">
                        {t("treasury:accounts.badges.sessionRequired")}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={acc.type_compte === "BANQUE" ? "secondary" : "default"}>
                      {t(`treasury:accounts.types.${acc.type_compte}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {acc.type_compte === "BANQUE" ? (
                      <div>
                        <div className="font-medium text-foreground">{acc.banque_nom}</div>
                        <div dir="ltr" className="font-mono text-xs tabular-nums">
                          {acc.rib_iban}
                        </div>
                      </div>
                    ) : (
                      <span>—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-end font-semibold text-foreground">
                    <span dir="ltr" className="tabular-nums">
                      {acc.solde_courant_tnd} TND
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={acc.statut === "ACTIF" ? "default" : "secondary"}>
                      {t(`treasury:accounts.statuses.${acc.statut}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setMovementsAccount(acc);
                          setMovementsPage(1);
                        }}
                      >
                        <History className="me-1 h-4 w-4" />
                        {t("treasury:accounts.actions.movements")}
                      </Button>
                      <Can permission="treasury:accounts_manage">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(acc)}>
                          <Edit3 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleToggleStatus(acc)}
                          title={
                            acc.statut === "ACTIF"
                              ? t("treasury:accounts.actions.deactivate")
                              : t("treasury:accounts.actions.activate")
                          }
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                      </Can>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Sheet */}
      <Sheet open={formOpen} onOpenChange={setFormOpen}>
        <SheetContent closeLabel={t("common:actions.close")} className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>
              {editing ? t("treasury:accounts.editAccount") : t("treasury:accounts.newAccount")}
            </SheetTitle>
            <SheetDescription>
              <RequiredFieldsLegend />
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="acc-code" required>
                  {t("treasury:accounts.form.code")}
                </Label>
                <Input
                  id="acc-code"
                  dir="ltr"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                  aria-required="true"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="acc-type" required>
                  {t("treasury:accounts.form.typeCompte")}
                </Label>
                <select
                  id="acc-type"
                  aria-required="true"
                  value={typeCompte}
                  onChange={(e) => {
                    const next = e.target.value as TreasuryAccountType;
                    setTypeCompte(next);
                    if (next === "BANQUE") setSessionRequired(false);
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="CAISSE">{t("treasury:accounts.types.CAISSE")}</option>
                  <option value="BANQUE">{t("treasury:accounts.types.BANQUE")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acc-lib-fr" required>
                {t("treasury:accounts.form.libelleFr")}
              </Label>
              <Input
                id="acc-lib-fr"
                value={libelleFr}
                onChange={(e) => setLibelleFr(e.target.value)}
                required
                aria-required="true"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acc-lib-ar">{t("treasury:accounts.form.libelleAr")}</Label>
              <Input
                id="acc-lib-ar"
                dir="rtl"
                value={libelleAr}
                onChange={(e) => setLibelleAr(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="acc-solde-init">{t("treasury:accounts.form.soldeInitial")}</Label>
                <Input
                  id="acc-solde-init"
                  dir="ltr"
                  className="tabular-nums"
                  value={soldeInitial}
                  onChange={(e) => setSoldeInitial(e.target.value)}
                />
              </div>
              {editing && (
                <div className="space-y-1.5">
                  <Label>{t("treasury:accounts.form.soldeCourantReadOnly")}</Label>
                  <Input
                    dir="ltr"
                    className="tabular-nums bg-muted"
                    value={`${editing.solde_courant_tnd} TND`}
                    readOnly
                    disabled
                  />
                </div>
              )}
            </div>

            {isBankForm && (
              <div className="space-y-4 rounded-md border border-border bg-muted/30 p-4">
                <div className="space-y-1.5">
                  <Label htmlFor="acc-bank" required={isBankForm}>
                    {t("treasury:accounts.form.banqueNom")}
                  </Label>
                  <Input
                    id="acc-bank"
                    value={banqueNom}
                    onChange={(e) => setBanqueNom(e.target.value)}
                    required={isBankForm}
                    aria-required={isBankForm}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="acc-rib" required={isBankForm}>
                    {t("treasury:accounts.form.ribIban")}
                  </Label>
                  <Input
                    id="acc-rib"
                    dir="ltr"
                    className="font-mono tabular-nums"
                    value={ribIban}
                    onChange={(e) => setRibIban(e.target.value)}
                    required={isBankForm}
                    aria-required={isBankForm}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="acc-agence">{t("treasury:accounts.form.agence")}</Label>
                  <Input
                    id="acc-agence"
                    value={agence}
                    onChange={(e) => setAgence(e.target.value)}
                  />
                </div>
              </div>
            )}

            {!isBankForm && (
              <div className="flex items-start justify-between gap-4 rounded-md border border-border p-4">
                <div className="space-y-1">
                  <Label htmlFor="acc-session">
                    {t("treasury:accounts.form.gestionSessionRequise")}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {t("treasury:accounts.form.gestionSessionHelp")}
                  </p>
                </div>
                <Switch
                  id="acc-session"
                  checked={sessionRequired}
                  onCheckedChange={setSessionRequired}
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t("common:actions.saving") : t("common:actions.save")}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Movements Sheet */}
      <Sheet open={Boolean(movementsAccount)} onOpenChange={handleMovementsOpenChange}>
        <SheetContent closeLabel={t("common:actions.close")} className="overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>
              {t("treasury:accounts.movements.title")} —{" "}
              <span dir="ltr" className="font-mono">
                {movementsAccount?.code}
              </span>
            </SheetTitle>
            <SheetDescription>{t("treasury:accounts.movements.subtitle")}</SheetDescription>
          </SheetHeader>
          <div className="mt-6 space-y-4">
            {movementsQuery.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : movementsQuery.isError ? (
              <ErrorState onRetry={() => void movementsQuery.refetch()} />
            ) : (movementsQuery.data?.data.length ?? 0) === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t("treasury:accounts.movements.empty")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-start">
                        {t("treasury:accounts.movements.date")}
                      </th>
                      <th className="px-3 py-2 text-start">
                        {t("treasury:accounts.movements.type")}
                      </th>
                      <th className="px-3 py-2 text-start">
                        {t("treasury:accounts.movements.reference")}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {t("treasury:accounts.movements.amount")}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {t("treasury:accounts.movements.balanceAfter")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {movementsQuery.data?.data.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span dir="ltr" className="tabular-nums">
                            {m.date_mouvement.slice(0, 10)}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1">
                            {m.sens === "ENTREE" ? (
                              <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5 text-destructive" />
                            )}
                            {t(`treasury:accounts.movements.types.${m.type_mouvement}`)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          <span dir="ltr" className="font-mono">
                            {m.reference_externe ?? "—"}
                          </span>
                          {m.motif ? ` — ${m.motif}` : ""}
                        </td>
                        <td className="px-3 py-2 text-end font-semibold">
                          <span dir="ltr" className="tabular-nums">
                            {m.sens === "ENTREE" ? "+" : "-"}
                            {m.montant_tnd}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-end">
                          <span dir="ltr" className="tabular-nums">
                            {m.solde_apres_tnd}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
