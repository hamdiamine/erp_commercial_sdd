import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Copy,
  Pencil,
  Plus,
  Search,
  Trash2
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  RequiredMark,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { useCatalogItemsListQuery } from "../../features/referentials/catalog-hooks.js";
import { useCustomerCategoriesQuery } from "../../features/referentials/customer-categories-hooks.js";
import { useCustomersQuery } from "../../features/referentials/customers-hooks.js";
import {
  useActivatePriceListMutation,
  useArchivePriceListMutation,
  useCreatePriceListMutation,
  useDuplicatePriceListMutation,
  usePriceListsQuery,
  useUpdatePriceListMutation
} from "../../features/referentials/price-lists-hooks.js";
import type {
  PriceList,
  PriceListScope,
  PriceListStatus
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const SCOPES: readonly PriceListScope[] = ["GLOBAL", "CATEGORIE_CLIENT", "CLIENT", "CONTRAT"];
const STATUSES: readonly PriceListStatus[] = ["BROUILLON", "ACTIVE", "ARCHIVEE"];

interface LineFormRow {
  article_id: string;
  qte_min: string;
  qte_max: string;
  prix_unitaire_ht: string;
  taux_remise_pct: string;
}

interface PriceListFormState {
  code: string;
  intitule: string;
  portee: PriceListScope;
  client_id: string;
  categorie_client_id: string;
  devise: "TND";
  date_debut: string;
  date_fin: string;
  statut: PriceListStatus;
  lignes: LineFormRow[];
}

interface DuplicateFormState {
  code: string;
  intitule: string;
  date_debut: string;
  date_fin: string;
  revision_pct: string;
}

function getDefaultDates(): { start: string; end: string } {
  const year = new Date().getUTCFullYear();
  return {
    start: `${String(year)}-01-01`,
    end: `${String(year)}-12-31`
  };
}

function createInitialFormState(): PriceListFormState {
  const { start, end } = getDefaultDates();
  return {
    code: "",
    intitule: "",
    portee: "GLOBAL",
    client_id: "",
    categorie_client_id: "",
    devise: "TND",
    date_debut: start,
    date_fin: end,
    statut: "BROUILLON",
    lignes: [
      {
        article_id: "",
        qte_min: "1.000",
        qte_max: "999999.000",
        prix_unitaire_ht: "0.000",
        taux_remise_pct: "0.00"
      }
    ]
  };
}

function hasLocalTierOverlap(lines: readonly LineFormRow[]): boolean {
  const byArticle = new Map<string, Array<{ min: number; max: number }>>();
  for (const line of lines) {
    if (!line.article_id) continue;
    const min = Number(line.qte_min);
    const max = Number(line.qte_max);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min) continue;
    const list = byArticle.get(line.article_id) ?? [];
    list.push({ min, max });
    byArticle.set(line.article_id, list);
  }
  for (const intervals of byArticle.values()) {
    intervals.sort((a, b) => a.min - b.min || a.max - b.max);
    for (let i = 1; i < intervals.length; i += 1) {
      if (intervals[i]!.min <= intervals[i - 1]!.max) {
        return true;
      }
    }
  }
  return false;
}

function statusBadgeVariant(
  statut: PriceListStatus
): "default" | "secondary" | "outline" {
  if (statut === "ACTIVE") return "default";
  if (statut === "BROUILLON") return "secondary";
  return "outline";
}

export function PriceListsPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const [search, setSearch] = React.useState("");
  const [scopeFilter, setScopeFilter] = React.useState<"" | PriceListScope>("");
  const [statusFilter, setStatusFilter] = React.useState<"" | PriceListStatus>("");

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<PriceList | null>(null);
  const [form, setForm] = React.useState<PriceListFormState>(createInitialFormState);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [duplicateTarget, setDuplicateTarget] = React.useState<PriceList | null>(null);
  const [duplicateForm, setDuplicateForm] = React.useState<DuplicateFormState>({
    code: "",
    intitule: "",
    date_debut: "",
    date_fin: "",
    revision_pct: "0"
  });
  const [duplicateError, setDuplicateError] = React.useState<string | null>(null);

  const priceListsQuery = usePriceListsQuery({
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(scopeFilter ? { portee: scopeFilter } : {}),
    ...(statusFilter ? { statut: statusFilter } : {})
  });

  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const categoriesQuery = useCustomerCategoriesQuery({ statut: "ACTIF" });
  const customersQuery = useCustomersQuery({ limit: 100, statut: "ACTIF" });

  const createMutation = useCreatePriceListMutation();
  const updateMutation = useUpdatePriceListMutation();
  const activateMutation = useActivatePriceListMutation();
  const archiveMutation = useArchivePriceListMutation();
  const duplicateMutation = useDuplicatePriceListMutation();

  const localOverlap = React.useMemo(() => hasLocalTierOverlap(form.lignes), [form.lignes]);

  function resolveApiErrorMessage(err: unknown): string {
    if (err instanceof ApiError) {
      const translated = t(`errors:api.${err.code}`, { defaultValue: "" });
      if (translated) return `${err.code} — ${translated}`;
      return err.message;
    }
    return t("errors:api.UNKNOWN");
  }

  function openCreateDialog(): void {
    setEditingItem(null);
    setForm(createInitialFormState());
    setFormError(null);
    setDialogOpen(true);
  }

  function openEditDialog(item: PriceList): void {
    setEditingItem(item);
    setForm({
      code: item.code,
      intitule: item.intitule,
      portee: item.portee,
      client_id: item.client_id ?? "",
      categorie_client_id: item.categorie_client_id ?? "",
      devise: "TND",
      date_debut: item.date_debut,
      date_fin: item.date_fin,
      statut: item.statut,
      lignes: item.lignes.map((line) => ({
        article_id: line.article_id,
        qte_min: line.qte_min,
        qte_max: line.qte_max,
        prix_unitaire_ht: line.prix_unitaire_ht,
        taux_remise_pct: line.taux_remise_pct
      }))
    });
    setFormError(null);
    setDialogOpen(true);
  }

  function openDuplicateDialog(item: PriceList): void {
    setDuplicateTarget(item);
    setDuplicateForm({
      code: `${item.code}-COPY`,
      intitule: `${item.intitule} (Copie)`,
      date_debut: item.date_debut,
      date_fin: item.date_fin,
      revision_pct: "0"
    });
    setDuplicateError(null);
  }

  function handleScopeChange(nextScope: PriceListScope): void {
    setForm((prev) => ({
      ...prev,
      portee: nextScope,
      client_id: nextScope === "CLIENT" || nextScope === "CONTRAT" ? prev.client_id : "",
      categorie_client_id: nextScope === "CATEGORIE_CLIENT" ? prev.categorie_client_id : ""
    }));
  }

  function handleAddLine(): void {
    setForm((prev) => ({
      ...prev,
      lignes: [
        ...prev.lignes,
        {
          article_id: "",
          qte_min: "1.000",
          qte_max: "999999.000",
          prix_unitaire_ht: "0.000",
          taux_remise_pct: "0.00"
        }
      ]
    }));
  }

  function handleRemoveLine(index: number): void {
    setForm((prev) => ({
      ...prev,
      lignes: prev.lignes.filter((_, i) => i !== index)
    }));
  }

  function handleLineFieldChange(index: number, field: keyof LineFormRow, value: string): void {
    setForm((prev) => ({
      ...prev,
      lignes: prev.lignes.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    const payloadLines = form.lignes.map((line) => ({
      article_id: line.article_id,
      qte_min: line.qte_min.trim(),
      qte_max: line.qte_max.trim(),
      prix_unitaire_ht: line.prix_unitaire_ht.trim(),
      taux_remise_pct: line.taux_remise_pct.trim() || "0.00"
    }));

    const clientId =
      form.portee === "CLIENT" || form.portee === "CONTRAT" ? form.client_id || null : null;
    const categorieClientId =
      form.portee === "CATEGORIE_CLIENT" ? form.categorie_client_id || null : null;

    try {
      if (editingItem) {
        await updateMutation.mutateAsync({
          id: editingItem.id,
          intitule: form.intitule.trim(),
          portee: form.portee,
          client_id: clientId,
          categorie_client_id: categorieClientId,
          devise: form.devise,
          date_debut: form.date_debut,
          date_fin: form.date_fin,
          statut: form.statut,
          lignes: payloadLines,
          version_lock: editingItem.version_lock
        });
        toast.success(t("referentials:priceLists.toasts.updated"));
      } else {
        await createMutation.mutateAsync({
          code: form.code.trim().toUpperCase(),
          intitule: form.intitule.trim(),
          portee: form.portee,
          client_id: clientId,
          categorie_client_id: categorieClientId,
          devise: form.devise,
          date_debut: form.date_debut,
          date_fin: form.date_fin,
          statut: form.statut,
          lignes: payloadLines
        });
        toast.success(t("referentials:priceLists.toasts.created"));
      }
      setDialogOpen(false);
    } catch (err) {
      const msg = resolveApiErrorMessage(err);
      setFormError(msg);
      toast.error(msg);
    }
  }

  async function handleActivate(item: PriceList): Promise<void> {
    try {
      await activateMutation.mutateAsync(item.id);
      toast.success(t("referentials:priceLists.toasts.activated"));
    } catch (err) {
      toast.error(resolveApiErrorMessage(err));
    }
  }

  async function handleArchive(item: PriceList): Promise<void> {
    try {
      await archiveMutation.mutateAsync(item.id);
      toast.success(t("referentials:priceLists.toasts.archived"));
    } catch (err) {
      toast.error(resolveApiErrorMessage(err));
    }
  }

  async function handleDuplicateSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!duplicateTarget) return;
    setDuplicateError(null);
    try {
      await duplicateMutation.mutateAsync({
        id: duplicateTarget.id,
        code: duplicateForm.code.trim().toUpperCase(),
        intitule: duplicateForm.intitule.trim(),
        date_debut: duplicateForm.date_debut,
        date_fin: duplicateForm.date_fin,
        revision_pct: Number(duplicateForm.revision_pct || "0")
      });
      toast.success(t("referentials:priceLists.toasts.duplicated"));
      setDuplicateTarget(null);
    } catch (err) {
      const msg = resolveApiErrorMessage(err);
      setDuplicateError(msg);
      toast.error(msg);
    }
  }

  function renderTargetCell(item: PriceList): React.ReactNode {
    if (item.portee === "GLOBAL") {
      return <span className="text-muted-foreground">{t("referentials:priceLists.targetAll")}</span>;
    }
    if (item.portee === "CATEGORIE_CLIENT") {
      const cat = item.categorie_client;
      if (!cat) return <span className="text-muted-foreground">—</span>;
      const label = isAr && cat.libelle_ar ? cat.libelle_ar : cat.libelle_fr;
      return (
        <div className="flex flex-col">
          <span className="text-xs font-medium text-muted-foreground" dir="ltr">
            {cat.code}
          </span>
          <span>{label}</span>
        </div>
      );
    }
    const client = item.client;
    if (!client) return <span className="text-muted-foreground">—</span>;
    return (
      <div className="flex flex-col">
        <span className="text-xs font-medium text-muted-foreground" dir="ltr">
          {client.code_client}
        </span>
        <span>{client.raison_sociale}</span>
      </div>
    );
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("referentials:priceLists.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("referentials:priceLists.subtitle")}
          </p>
        </div>

        <Can permission="price_lists:manage">
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {t("referentials:priceLists.createButton")}
          </Button>
        </Can>
      </div>

      <Card>
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("referentials:priceLists.filters.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              aria-label={t("referentials:priceLists.filters.scopeLabel")}
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as "" | PriceListScope)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">{t("referentials:priceLists.filters.allScopes")}</option>
              {SCOPES.map((sc) => (
                <option key={sc} value={sc}>
                  {t(`referentials:priceLists.scopes.${sc}`)}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:priceLists.filters.statusLabel")}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "" | PriceListStatus)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
            >
              <option value="">{t("referentials:priceLists.filters.allStatuses")}</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {t(`referentials:priceLists.statuses.${st}`)}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {priceListsQuery.isLoading ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : priceListsQuery.isError ? (
            <div className="p-6">
              <ErrorState onRetry={() => void priceListsQuery.refetch()} />
            </div>
          ) : !priceListsQuery.data || priceListsQuery.data.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={t("referentials:priceLists.emptyTitle")}
                description={t("referentials:priceLists.emptyDescription")}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("referentials:priceLists.columns.code")}</TableHead>
                    <TableHead>{t("referentials:priceLists.columns.intitule")}</TableHead>
                    <TableHead>{t("referentials:priceLists.columns.target")}</TableHead>
                    <TableHead>{t("referentials:priceLists.columns.validity")}</TableHead>
                    <TableHead>{t("referentials:priceLists.columns.linesCount")}</TableHead>
                    <TableHead>{t("referentials:priceLists.columns.statut")}</TableHead>
                    <TableHead className="text-end">
                      {t("referentials:priceLists.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {priceListsQuery.data.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium tabular-nums" dir="ltr">
                        {item.code}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-foreground">{item.intitule}</div>
                        <div className="text-xs text-muted-foreground">
                          {t(`referentials:priceLists.scopes.${item.portee}`)}
                        </div>
                      </TableCell>
                      <TableCell>{renderTargetCell(item)}</TableCell>
                      <TableCell className="tabular-nums whitespace-nowrap" dir="ltr">
                        {item.date_debut} → {item.date_fin}
                      </TableCell>
                      <TableCell className="tabular-nums" dir="ltr">
                        {item.lignes.length}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(item.statut)}>
                          {t(`referentials:priceLists.statuses.${item.statut}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <Can permission="price_lists:manage">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEditDialog(item)}
                            >
                              <Pencil className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                              {t("referentials:priceLists.actions.edit")}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openDuplicateDialog(item)}
                            >
                              <Copy className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                              {t("referentials:priceLists.actions.duplicate")}
                            </Button>
                            {item.statut !== "ACTIVE" ? (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={activateMutation.isPending}
                                onClick={() => void handleActivate(item)}
                              >
                                <CheckCircle2 className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                                {t("referentials:priceLists.actions.activate")}
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={archiveMutation.isPending}
                                onClick={() => void handleArchive(item)}
                              >
                                <Archive className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                                {t("referentials:priceLists.actions.archive")}
                              </Button>
                            )}
                          </div>
                        </Can>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Master-Detail Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          className="max-h-[90vh] max-w-5xl overflow-y-auto"
          closeLabel={t("common:actions.close")}
        >
          <DialogHeader>
            <DialogTitle>
              {editingItem
                ? t("referentials:priceLists.dialog.editTitle", { code: editingItem.code })
                : t("referentials:priceLists.dialog.createTitle")}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            {/* Header section */}
            <div className="space-y-4 rounded-lg border border-border p-4">
              <h2 className="text-sm font-semibold text-foreground">
                {t("referentials:priceLists.dialog.headerSection")}
              </h2>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pl-code" required={!editingItem}>
                    {t("referentials:priceLists.fields.code")}
                  </Label>
                  <Input
                    id="pl-code"
                    dir="ltr"
                    required
                    aria-required={!editingItem}
                    disabled={Boolean(editingItem)}
                    value={form.code}
                    onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
                    placeholder={t("referentials:priceLists.fields.codePlaceholder")}
                  />
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="pl-intitule" required>
                    {t("referentials:priceLists.fields.intitule")}
                  </Label>
                  <Input
                    id="pl-intitule"
                    required
                    aria-required="true"
                    value={form.intitule}
                    onChange={(e) => setForm((prev) => ({ ...prev, intitule: e.target.value }))}
                    placeholder={t("referentials:priceLists.fields.intitulePlaceholder")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pl-portee" required>
                    {t("referentials:priceLists.fields.portee")}
                  </Label>
                  <select
                    id="pl-portee"
                    aria-required="true"
                    value={form.portee}
                    onChange={(e) => handleScopeChange(e.target.value as PriceListScope)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                  >
                    {SCOPES.map((sc) => (
                      <option key={sc} value={sc}>
                        {t(`referentials:priceLists.scopes.${sc}`)}
                      </option>
                    ))}
                  </select>
                </div>

                {form.portee === "CATEGORIE_CLIENT" ? (
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="pl-category" required>
                      {t("referentials:priceLists.fields.category")}
                    </Label>
                    <select
                      id="pl-category"
                      required
                      aria-required="true"
                      value={form.categorie_client_id}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, categorie_client_id: e.target.value }))
                      }
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                    >
                      <option value="">
                        {t("referentials:priceLists.fields.categoryPlaceholder")}
                      </option>
                      {(categoriesQuery.data ?? []).map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.code} — {isAr && cat.libelle_ar ? cat.libelle_ar : cat.libelle_fr}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {form.portee === "CLIENT" || form.portee === "CONTRAT" ? (
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="pl-client" required>
                      {t("referentials:priceLists.fields.client")}
                    </Label>
                    <select
                      id="pl-client"
                      required
                      aria-required="true"
                      value={form.client_id}
                      onChange={(e) => setForm((prev) => ({ ...prev, client_id: e.target.value }))}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                    >
                      <option value="">
                        {t("referentials:priceLists.fields.clientPlaceholder")}
                      </option>
                      {(customersQuery.data?.data ?? []).map((cust) => (
                        <option key={cust.id} value={cust.id}>
                          {cust.code_client} — {cust.raison_sociale}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="pl-devise">{t("referentials:priceLists.fields.devise")}</Label>
                  <Input id="pl-devise" dir="ltr" value={form.devise} disabled />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pl-date-debut" required>
                    {t("referentials:priceLists.fields.dateDebut")}
                  </Label>
                  <Input
                    id="pl-date-debut"
                    type="date"
                    dir="ltr"
                    required
                    aria-required="true"
                    value={form.date_debut}
                    onChange={(e) => setForm((prev) => ({ ...prev, date_debut: e.target.value }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pl-date-fin" required>
                    {t("referentials:priceLists.fields.dateFin")}
                  </Label>
                  <Input
                    id="pl-date-fin"
                    type="date"
                    dir="ltr"
                    required
                    aria-required="true"
                    value={form.date_fin}
                    onChange={(e) => setForm((prev) => ({ ...prev, date_fin: e.target.value }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pl-statut">{t("referentials:priceLists.fields.statut")}</Label>
                  <select
                    id="pl-statut"
                    value={form.statut}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, statut: e.target.value as PriceListStatus }))
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {t(`referentials:priceLists.statuses.${st}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Dynamic Lines Table */}
            <div className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    {t("referentials:priceLists.dialog.linesSection")}
                    {form.statut === "ACTIVE" ? <RequiredMark /> : null}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {t("referentials:priceLists.dialog.linesHint")}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={handleAddLine}>
                  <Plus className="me-1 h-3.5 w-3.5" aria-hidden="true" />
                  {t("referentials:priceLists.actions.addLine")}
                </Button>
              </div>

              {localOverlap ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t("referentials:priceLists.dialog.overlapWarning")}</span>
                </div>
              ) : null}

              {form.lignes.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  {t("referentials:priceLists.dialog.noLines")}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[220px]">
                          {t("referentials:priceLists.fields.article")}
                          <RequiredMark />
                        </TableHead>
                        <TableHead className="w-[120px]">
                          {t("referentials:priceLists.fields.qteMin")}
                          <RequiredMark />
                        </TableHead>
                        <TableHead className="w-[120px]">
                          {t("referentials:priceLists.fields.qteMax")}
                          <RequiredMark />
                        </TableHead>
                        <TableHead className="w-[140px]">
                          {t("referentials:priceLists.fields.prixHt")}
                          <RequiredMark />
                        </TableHead>
                        <TableHead className="w-[110px]">
                          {t("referentials:priceLists.fields.remisePct")}
                        </TableHead>
                        <TableHead className="w-[56px]" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {form.lignes.map((line, index) => (
                        <TableRow key={index}>
                          <TableCell>
                            <select
                              required
                              aria-required="true"
                              aria-label={t("referentials:priceLists.fields.article")}
                              value={line.article_id}
                              onChange={(e) =>
                                handleLineFieldChange(index, "article_id", e.target.value)
                              }
                              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                            >
                              <option value="">
                                {t("referentials:priceLists.fields.articlePlaceholder")}
                              </option>
                              {(articlesQuery.data ?? []).map((art) => (
                                <option key={art.id} value={art.id}>
                                  {art.code} —{" "}
                                  {isAr && art.designation_ar
                                    ? art.designation_ar
                                    : art.designation_fr}
                                </option>
                              ))}
                            </select>
                          </TableCell>
                          <TableCell>
                            <Input
                              dir="ltr"
                              required
                              aria-required="true"
                              value={line.qte_min}
                              onChange={(e) =>
                                handleLineFieldChange(index, "qte_min", e.target.value)
                              }
                              className="tabular-nums"
                              placeholder="1.000"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              dir="ltr"
                              required
                              aria-required="true"
                              value={line.qte_max}
                              onChange={(e) =>
                                handleLineFieldChange(index, "qte_max", e.target.value)
                              }
                              className="tabular-nums"
                              placeholder="10.000"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              dir="ltr"
                              required
                              aria-required="true"
                              value={line.prix_unitaire_ht}
                              onChange={(e) =>
                                handleLineFieldChange(index, "prix_unitaire_ht", e.target.value)
                              }
                              className="tabular-nums"
                              placeholder="100.000"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              dir="ltr"
                              required
                              value={line.taux_remise_pct}
                              onChange={(e) =>
                                handleLineFieldChange(index, "taux_remise_pct", e.target.value)
                              }
                              className="tabular-nums"
                              placeholder="0.00"
                            />
                          </TableCell>
                          <TableCell className="text-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={t("referentials:priceLists.actions.removeLine")}
                              onClick={() => handleRemoveLine(index)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            <RequiredFieldsLegend />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? t("common:actions.saving") : t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Duplicate Dialog */}
      <Dialog
        open={Boolean(duplicateTarget)}
        onOpenChange={(open) => {
          if (!open) setDuplicateTarget(null);
        }}
      >
        <DialogContent className="max-w-lg" closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {t("referentials:priceLists.duplicateDialog.title", {
                code: duplicateTarget?.code ?? ""
              })}
            </DialogTitle>
            <DialogDescription>
              {t("referentials:priceLists.duplicateDialog.description")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleDuplicateSubmit(e)} className="space-y-4">
            {duplicateError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{duplicateError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="dup-code" required>
                {t("referentials:priceLists.duplicateDialog.newCode")}
              </Label>
              <Input
                id="dup-code"
                dir="ltr"
                required
                aria-required="true"
                value={duplicateForm.code}
                onChange={(e) => setDuplicateForm((prev) => ({ ...prev, code: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dup-intitule" required>
                {t("referentials:priceLists.duplicateDialog.newIntitule")}
              </Label>
              <Input
                id="dup-intitule"
                required
                aria-required="true"
                value={duplicateForm.intitule}
                onChange={(e) =>
                  setDuplicateForm((prev) => ({ ...prev, intitule: e.target.value }))
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dup-start" required>
                  {t("referentials:priceLists.duplicateDialog.dateDebut")}
                </Label>
                <Input
                  id="dup-start"
                  type="date"
                  dir="ltr"
                  required
                  aria-required="true"
                  value={duplicateForm.date_debut}
                  onChange={(e) =>
                    setDuplicateForm((prev) => ({ ...prev, date_debut: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dup-end" required>
                  {t("referentials:priceLists.duplicateDialog.dateFin")}
                </Label>
                <Input
                  id="dup-end"
                  type="date"
                  dir="ltr"
                  required
                  aria-required="true"
                  value={duplicateForm.date_fin}
                  onChange={(e) =>
                    setDuplicateForm((prev) => ({ ...prev, date_fin: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dup-rev">
                {t("referentials:priceLists.duplicateDialog.revisionPct")}
              </Label>
              <Input
                id="dup-rev"
                type="number"
                step="0.01"
                dir="ltr"
                value={duplicateForm.revision_pct}
                onChange={(e) =>
                  setDuplicateForm((prev) => ({ ...prev, revision_pct: e.target.value }))
                }
                className="tabular-nums"
              />
              <p className="text-xs text-muted-foreground">
                {t("referentials:priceLists.duplicateDialog.revisionHint")}
              </p>
            </div>

            <RequiredFieldsLegend />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDuplicateTarget(null)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={duplicateMutation.isPending}>
                {duplicateMutation.isPending
                  ? t("common:actions.saving")
                  : t("referentials:priceLists.duplicateDialog.confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
