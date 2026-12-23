import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertCircle, History, Plus, Power, Search, Tags } from "lucide-react";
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
import {
  useAvailablePricingArticlesQuery,
  useCreatePricingMutation,
  usePricingFamiliesQuery,
  usePricingListQuery,
  useUpdatePricingStatusMutation
} from "../../features/referentials/pricing-hooks.js";
import { useSectorsListQuery } from "../../features/referentials/sectors-hooks.js";
import { useVatRatesQuery } from "../../features/referentials/vat-hooks.js";
import type { ActiveStatus, PricingItem } from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";
import { PricingPeriodsSheet } from "./pricing-periods-sheet.js";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TND_AMOUNT_REGEX = /^\d+(\.\d{1,3})?$/;

function normalizeToMillimes(raw: string): string {
  const trimmed = raw.trim().replace(",", ".");
  const [intPart = "0", decPart = ""] = trimmed.split(".");
  return `${intPart}.${decPart.padEnd(3, "0").slice(0, 3)}`;
}

const createPricingFormSchema = z.object({
  article_id: z.string().uuid(),
  secteur_zone_id: z.string().optional(),
  categorie_client_id: z.string().optional(),
  tva_id: z.string().uuid(),
  prix_unitaire_ht: z.string().trim().regex(TND_AMOUNT_REGEX),
  date_debut: z.string().regex(ISO_DATE_REGEX)
});

type CreatePricingFormValues = z.infer<typeof createPricingFormSchema>;

export function PricingPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isAr = i18n.language === "ar";

  // Filters
  const [articleFilter, setArticleFilter] = React.useState("");
  const [sectorFilter, setSectorFilter] = React.useState("");
  const [customerCategoryFilter, setCustomerCategoryFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<ActiveStatus | "">("");

  // Dialog & Drawer states
  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedPricingId, setSelectedPricingId] = React.useState<string | null>(null);
  const [periodsOpen, setPeriodsOpen] = React.useState(false);
  const [apiError, setApiError] = React.useState<string | null>(null);
  const [articleSearch, setArticleSearch] = React.useState("");
  const [collisionNotice, setCollisionNotice] = React.useState<string | null>(null);

  // Reference datasets
  const articlesQuery = useCatalogItemsListQuery("ACTIF");
  const familiesQuery = usePricingFamiliesQuery();
  const sectorsQuery = useSectorsListQuery({ statut: "ACTIF" });
  const customerCategoriesQuery = useCustomerCategoriesQuery({ statut: "ACTIF" });
  const vatQuery = useVatRatesQuery({ statut: "ACTIF" });

  const articles = React.useMemo(() => articlesQuery.data ?? [], [articlesQuery.data]);
  const families = React.useMemo(() => familiesQuery.data ?? [], [familiesQuery.data]);
  const sectors = React.useMemo(() => sectorsQuery.data ?? [], [sectorsQuery.data]);
  const customerCategories = React.useMemo(
    () => customerCategoriesQuery.data ?? [],
    [customerCategoriesQuery.data]
  );
  const activeVatRates = React.useMemo(() => vatQuery.data ?? [], [vatQuery.data]);

  const familyDefaultVatMap = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const fam of families) {
      map.set(fam.id, fam.tva_defaut_id);
    }
    return map;
  }, [families]);

  const selectedFilterArticle = React.useMemo(
    () => articles.find((a) => a.id === articleFilter) ?? null,
    [articles, articleFilter]
  );

  // Dynamic sector filter options when an article is chosen
  const filterSectors = React.useMemo(() => {
    if (!selectedFilterArticle) return sectors;
    if (!selectedFilterArticle.type_entite_indexation_id) return [];
    return sectors.filter(
      (s) => s.type_entite_id === selectedFilterArticle.type_entite_indexation_id
    );
  }, [selectedFilterArticle, sectors]);

  // Reset sectorFilter if it no longer matches the selected article's entity type
  React.useEffect(() => {
    if (sectorFilter && !filterSectors.some((s) => s.id === sectorFilter)) {
      setSectorFilter("");
    }
  }, [sectorFilter, filterSectors]);

  // Pricing list query
  const pricingQuery = usePricingListQuery({
    ...(articleFilter ? { articleId: articleFilter } : {}),
    ...(sectorFilter ? { secteurZoneId: sectorFilter } : {}),
    ...(customerCategoryFilter ? { categorieClientId: customerCategoryFilter } : {}),
    ...(statusFilter ? { statut: statusFilter } : {})
  });

  const createMut = useCreatePricingMutation();
  const statusMut = useUpdatePricingStatusMutation();

  const form = useForm<CreatePricingFormValues>({
    resolver: zodResolver(createPricingFormSchema),
    defaultValues: {
      article_id: "",
      secteur_zone_id: "",
      categorie_client_id: "",
      tva_id: "",
      prix_unitaire_ht: "0.000",
      date_debut: new Date().toISOString().slice(0, 10)
    }
  });

  const watchedModalArticleId = form.watch("article_id");
  const watchedModalCategoryId = form.watch("categorie_client_id");
  const watchedModalSectorId = form.watch("secteur_zone_id");

  const availableArticlesQuery = useAvailablePricingArticlesQuery({
    categorieClientId: watchedModalCategoryId || undefined,
    entiteIndexationId: watchedModalSectorId || undefined,
    q: articleSearch.trim() || undefined,
    enabled: createOpen
  });

  const availableArticles = React.useMemo(
    () => availableArticlesQuery.data ?? [],
    [availableArticlesQuery.data]
  );

  const modalArticle = React.useMemo(() => {
    if (!watchedModalArticleId) return null;
    const fromAvailable = availableArticles.find((a) => a.id === watchedModalArticleId);
    if (fromAvailable) return fromAvailable;
    const fromAll = articles.find((a) => a.id === watchedModalArticleId);
    if (!fromAll) return null;
    return {
      id: fromAll.id,
      code: fromAll.code,
      designation_fr: fromAll.designation_fr,
      designation_ar: fromAll.designation_ar,
      type_entite_indexation_id: fromAll.type_entite_indexation_id,
      famille_id: fromAll.famille_id,
      tva_defaut_id: familyDefaultVatMap.get(fromAll.famille_id) ?? ""
    };
  }, [availableArticles, articles, familyDefaultVatMap, watchedModalArticleId]);

  const modalSectors = React.useMemo(() => {
    if (!modalArticle || !modalArticle.type_entite_indexation_id) return [];
    return sectors.filter((s) => s.type_entite_id === modalArticle.type_entite_indexation_id);
  }, [modalArticle, sectors]);

  // Pre-fill VAT with the article family's default VAT & keep entity coherent when article changes
  React.useEffect(() => {
    if (!modalArticle) return;
    const defaultVatId = modalArticle.tva_defaut_id || familyDefaultVatMap.get(modalArticle.famille_id);
    if (defaultVatId && activeVatRates.some((v) => v.id === defaultVatId)) {
      form.setValue("tva_id", defaultVatId, { shouldValidate: true });
    }
    const currentSectorId = form.getValues("secteur_zone_id");
    if (currentSectorId) {
      const stillValid =
        Boolean(modalArticle.type_entite_indexation_id) &&
        sectors.some(
          (s) => s.id === currentSectorId && s.type_entite_id === modalArticle.type_entite_indexation_id
        );
      if (!stillValid) {
        form.setValue("secteur_zone_id", "");
      }
    }
  }, [modalArticle, familyDefaultVatMap, activeVatRates, sectors, form]);

  // Reset article selection with an inline notice if changing category/entity creates a pricing collision
  React.useEffect(() => {
    if (!createOpen || !watchedModalArticleId) return;
    if (!availableArticlesQuery.isSuccess || availableArticlesQuery.isFetching) return;

    const isStillAvailable = availableArticles.some((a) => a.id === watchedModalArticleId);
    if (isStillAvailable) return;

    const trimmedSearch = articleSearch.trim().toLowerCase();
    const matchesSearch =
      !trimmedSearch ||
      !modalArticle ||
      [modalArticle.code, modalArticle.designation_fr, modalArticle.designation_ar ?? ""].some(
        (field) => field.toLowerCase().includes(trimmedSearch)
      );

    if (!matchesSearch) return;

    const label = modalArticle
      ? `${modalArticle.code} — ${
          isAr && modalArticle.designation_ar
            ? modalArticle.designation_ar
            : modalArticle.designation_fr
        }`
      : watchedModalArticleId;

    form.setValue("article_id", "", { shouldValidate: true });
    setCollisionNotice(
      t("referentials:pricing.createDialog.articleCollisionReset", { article: label })
    );
  }, [
    createOpen,
    watchedModalArticleId,
    availableArticlesQuery.isSuccess,
    availableArticlesQuery.isFetching,
    availableArticles,
    articleSearch,
    modalArticle,
    isAr,
    form,
    t
  ]);

  const resolveApiError = React.useCallback(
    (err: unknown): string => {
      if (err instanceof ApiError) {
        const key = `errors:api.${err.code}`;
        const translated = t(key);
        return translated !== key ? translated : err.message;
      }
      return t("errors:api.UNKNOWN");
    },
    [t]
  );

  const openCreateModal = () => {
    setApiError(null);
    setArticleSearch("");
    setCollisionNotice(null);
    const initialVat = activeVatRates[0]?.id ?? "";

    form.reset({
      article_id: "",
      secteur_zone_id: "",
      categorie_client_id: "",
      tva_id: initialVat,
      prix_unitaire_ht: "0.000",
      date_debut: new Date().toISOString().slice(0, 10)
    });
    setCreateOpen(true);
  };

  const onCreateSubmit = form.handleSubmit(async (values) => {
    setApiError(null);
    try {
      await createMut.mutateAsync({
        article_id: values.article_id,
        secteur_zone_id:
          modalArticle?.type_entite_indexation_id && values.secteur_zone_id
            ? values.secteur_zone_id
            : null,
        categorie_client_id: values.categorie_client_id || null,
        tva_id: values.tva_id,
        prix_unitaire_ht: normalizeToMillimes(values.prix_unitaire_ht),
        date_debut: values.date_debut
      });
      toast.success(t("referentials:pricing.toasts.created"));
      setCreateOpen(false);
    } catch (err) {
      setApiError(resolveApiError(err));
    }
  });

  const handleToggleStatus = async (item: PricingItem) => {
    const nextStatus: ActiveStatus = item.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMut.mutateAsync({
        id: item.id,
        statut: nextStatus,
        version_lock: item.version_lock
      });
      toast.success(t("referentials:pricing.toasts.statusUpdated"));
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

  const openPeriodsDrawer = (pricingId: string) => {
    setSelectedPricingId(pricingId);
    setPeriodsOpen(true);
  };

  const rows = pricingQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <Tags className="h-6 w-6 text-primary" />
            <span>{t("referentials:pricing.title")}</span>
          </h1>
          <p className="text-sm text-muted-foreground">{t("referentials:pricing.subtitle")}</p>
        </div>

        <Can permission="price_lists:manage">
          <Button type="button" onClick={openCreateModal} className="gap-2 self-start sm:self-auto">
            <Plus className="h-4 w-4" />
            <span>{t("referentials:pricing.newButton")}</span>
          </Button>
        </Can>
      </div>

      {/* Filters Card */}
      <Card>
        <CardHeader className="pb-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            {/* Article filter */}
            <div className="space-y-1.5">
              <Label htmlFor="filter-article">{t("referentials:pricing.filters.article")}</Label>
              <select
                id="filter-article"
                value={articleFilter}
                onChange={(e) => setArticleFilter(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{t("referentials:pricing.filters.allArticles")}</option>
                {articles.map((art) => (
                  <option key={art.id} value={art.id}>
                    {art.code} — {isAr && art.designation_ar ? art.designation_ar : art.designation_fr}
                  </option>
                ))}
              </select>
            </div>

            {/* Dynamic Entity filter */}
            <div className="space-y-1.5">
              <Label htmlFor="filter-entity">{t("referentials:pricing.filters.entity")}</Label>
              <select
                id="filter-entity"
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                disabled={Boolean(
                  selectedFilterArticle && !selectedFilterArticle.type_entite_indexation_id
                )}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">
                  {selectedFilterArticle && !selectedFilterArticle.type_entite_indexation_id
                    ? t("referentials:pricing.filters.entityNotIndexed")
                    : t("referentials:pricing.filters.allEntities")}
                </option>
                {filterSectors.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.code} — {isAr && sec.libelle_ar ? sec.libelle_ar : sec.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            {/* Customer category filter */}
            <div className="space-y-1.5">
              <Label htmlFor="filter-customer-category">
                {t("referentials:pricing.filters.customerCategory")}
              </Label>
              <select
                id="filter-customer-category"
                value={customerCategoryFilter}
                onChange={(e) => setCustomerCategoryFilter(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{t("referentials:pricing.filters.allCustomerCategories")}</option>
                {customerCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} — {isAr && cat.libelle_ar ? cat.libelle_ar : cat.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            {/* Status filter */}
            <div className="space-y-1.5">
              <Label htmlFor="filter-status">{t("referentials:pricing.filters.status")}</Label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ActiveStatus | "")}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{t("referentials:pricing.filters.allStatuses")}</option>
                <option value="ACTIF">{t("referentials:pricing.status.ACTIF")}</option>
                <option value="INACTIF">{t("referentials:pricing.status.INACTIF")}</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {pricingQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : pricingQuery.isError ? (
            <ErrorState onRetry={() => void pricingQuery.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={t("referentials:pricing.emptyTitle")}
              description={t("referentials:pricing.emptyDescription")}
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("referentials:pricing.columns.article")}</TableHead>
                    <TableHead>{t("referentials:pricing.columns.entity")}</TableHead>
                    <TableHead>{t("referentials:pricing.columns.customerCategory")}</TableHead>
                    <TableHead>{t("referentials:pricing.columns.currentPriceHt")}</TableHead>
                    <TableHead>{t("referentials:pricing.columns.currentVat")}</TableHead>
                    <TableHead>{t("referentials:pricing.columns.currentStartDate")}</TableHead>
                    <TableHead>{t("referentials:pricing.columns.status")}</TableHead>
                    <TableHead className="text-end">
                      {t("referentials:pricing.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((item) => {
                    const artLabel =
                      isAr && item.article.designation_ar
                        ? item.article.designation_ar
                        : item.article.designation_fr;
                    const secLabel = item.secteur_zone
                      ? isAr && item.secteur_zone.libelle_ar
                        ? item.secteur_zone.libelle_ar
                        : item.secteur_zone.libelle_fr
                      : null;

                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="flex flex-col">
                            <span dir="ltr" className="font-mono text-xs font-semibold">
                              {item.article.code}
                            </span>
                            <span className="text-sm text-foreground">{artLabel}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {item.secteur_zone ? (
                            <div className="flex flex-col">
                              <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                                {item.secteur_zone.code}
                              </span>
                              <span className="text-sm">{secLabel}</span>
                            </div>
                          ) : (
                            <Badge variant="secondary">
                              {t("referentials:pricing.labels.globalEntity")}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {item.categorie_client ? (
                            <div className="flex flex-col">
                              <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                                {item.categorie_client.code}
                              </span>
                              <span className="text-sm">
                                {isAr && item.categorie_client.libelle_ar
                                  ? item.categorie_client.libelle_ar
                                  : item.categorie_client.libelle_fr}
                              </span>
                            </div>
                          ) : item.categorie_client_id ? (
                            <span dir="ltr" className="font-mono text-xs">
                              {item.categorie_client_id.slice(0, 8)}
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              {t("referentials:pricing.labels.allCategories")}
                            </span>
                          )}
                        </TableCell>
                        <TableCell dir="ltr" className="font-mono text-sm font-semibold tabular-nums">
                          {item.current_period ? item.current_period.prix_unitaire_ht : "—"}
                        </TableCell>
                        <TableCell dir="ltr" className="font-mono text-sm tabular-nums">
                          {item.current_period
                            ? `${item.current_period.tva.code} (${item.current_period.tva.taux}%)`
                            : "—"}
                        </TableCell>
                        <TableCell dir="ltr" className="font-mono text-sm tabular-nums">
                          {item.current_period ? item.current_period.date_debut : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={item.statut === "ACTIF" ? "success" : "secondary"}>
                            {t(`referentials:pricing.status.${item.statut}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-end">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openPeriodsDrawer(item.id)}
                              className="gap-1.5"
                            >
                              <History className="h-3.5 w-3.5" />
                              <span>{t("referentials:pricing.actions.managePeriods")}</span>
                            </Button>

                            <Can permission="price_lists:manage">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                title={
                                  item.statut === "ACTIF"
                                    ? t("referentials:pricing.actions.deactivate")
                                    : t("referentials:pricing.actions.activate")
                                }
                                onClick={() => void handleToggleStatus(item)}
                                disabled={statusMut.isPending}
                              >
                                <Power className="h-4 w-4" />
                              </Button>
                            </Can>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Pricing Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent closeLabel={t("common:actions.close")} className="sm:max-w-lg">
          <DialogHeader className="text-start">
            <DialogTitle>{t("referentials:pricing.createDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("referentials:pricing.createDialog.description")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={onCreateSubmit} className="space-y-4">
            {apiError && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{apiError}</span>
              </div>
            )}

            {collisionNotice && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-muted p-3 text-sm text-foreground"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                <span>{collisionNotice}</span>
              </div>
            )}

            {/* Customer category (optional — placed first so selecting a category immediately refreshes eligible articles) */}
            <div className="space-y-1.5">
              <Label htmlFor="create-pricing-category">
                {t("referentials:pricing.createDialog.customerCategoryLabel")}
              </Label>
              <select
                id="create-pricing-category"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register("categorie_client_id", {
                  onChange: () => setCollisionNotice(null)
                })}
              >
                <option value="">
                  {t("referentials:pricing.createDialog.customerCategoryPlaceholder")}
                </option>
                {customerCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} — {isAr && cat.libelle_ar ? cat.libelle_ar : cat.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            {/* Article (contextually filtered by GET /api/referentials/pricing/available-articles) */}
            <div className="space-y-1.5">
              <Label htmlFor="create-pricing-article" required>
                {t("referentials:pricing.createDialog.articleLabel")}
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="create-pricing-article-search"
                  type="search"
                  value={articleSearch}
                  onChange={(e) => setArticleSearch(e.target.value)}
                  placeholder={t("referentials:pricing.createDialog.articleSearchPlaceholder")}
                  className="ps-9"
                />
              </div>
              <select
                id="create-pricing-article"
                aria-required="true"
                disabled={availableArticlesQuery.isLoading || availableArticles.length === 0}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register("article_id", {
                  onChange: () => setCollisionNotice(null)
                })}
              >
                <option value="">
                  {availableArticlesQuery.isLoading
                    ? t("referentials:pricing.createDialog.articleLoading")
                    : availableArticles.length === 0
                      ? articleSearch.trim()
                        ? t("referentials:pricing.createDialog.articleEmptySearch")
                        : t("referentials:pricing.createDialog.articleEmptyAllPriced")
                      : t("referentials:pricing.createDialog.articlePlaceholder")}
                </option>
                {availableArticles.map((art) => (
                  <option key={art.id} value={art.id}>
                    {art.code} — {isAr && art.designation_ar ? art.designation_ar : art.designation_fr}
                  </option>
                ))}
              </select>
              {!availableArticlesQuery.isLoading &&
                availableArticlesQuery.isSuccess &&
                availableArticles.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    {articleSearch.trim()
                      ? t("referentials:pricing.createDialog.articleEmptySearch")
                      : t("referentials:pricing.createDialog.articleEmptyAllPriced")}
                  </p>
                )}
            </div>

            {/* Entity (dynamically filtered by article.type_entite_indexation_id) */}
            <div className="space-y-1.5">
              <Label htmlFor="create-pricing-entity">
                {t("referentials:pricing.createDialog.entityLabel")}
              </Label>
              <select
                id="create-pricing-entity"
                disabled={!modalArticle || !modalArticle.type_entite_indexation_id}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register("secteur_zone_id", {
                  onChange: () => setCollisionNotice(null)
                })}
              >
                <option value="">
                  {modalArticle && !modalArticle.type_entite_indexation_id
                    ? t("referentials:pricing.labels.globalEntity")
                    : t("referentials:pricing.createDialog.entityPlaceholder")}
                </option>
                {modalSectors.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.code} — {isAr && sec.libelle_ar ? sec.libelle_ar : sec.libelle_fr}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                {modalArticle && !modalArticle.type_entite_indexation_id
                  ? t("referentials:pricing.createDialog.entityGlobalHint")
                  : t("referentials:pricing.createDialog.entityFilteredHint")}
              </p>
            </div>

            {/* VAT (pre-filled from article family's default VAT) */}
            <div className="space-y-1.5">
              <Label htmlFor="create-pricing-vat" required>
                {t("referentials:pricing.createDialog.vatLabel")}
              </Label>
              <select
                id="create-pricing-vat"
                aria-required="true"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...form.register("tva_id")}
              >
                <option value="">{t("referentials:pricing.createDialog.vatPlaceholder")}</option>
                {activeVatRates.map((vat) => (
                  <option key={vat.id} value={vat.id}>
                    {vat.code} — {vat.taux}% ({isAr && vat.libelle_ar ? vat.libelle_ar : vat.libelle})
                  </option>
                ))}
              </select>
            </div>

            {/* Price HT (TND 3 decimals LTR) & Date Début */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="create-pricing-price" required>
                  {t("referentials:pricing.createDialog.priceHtLabel")}
                </Label>
                <Input
                  id="create-pricing-price"
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  placeholder="0.000"
                  aria-required="true"
                  className="font-mono tabular-nums"
                  {...form.register("prix_unitaire_ht")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-pricing-date" required>
                  {t("referentials:pricing.createDialog.startDateLabel")}
                </Label>
                <Input
                  id="create-pricing-date"
                  type="date"
                  dir="ltr"
                  aria-required="true"
                  className="tabular-nums"
                  {...form.register("date_debut")}
                />
              </div>
            </div>

            <RequiredFieldsLegend />

            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending
                  ? t("common:actions.saving")
                  : t("referentials:pricing.createDialog.submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Periods History Sheet / Drawer */}
      <PricingPeriodsSheet
        pricingId={selectedPricingId}
        open={periodsOpen}
        onOpenChange={setPeriodsOpen}
        activeVatRates={activeVatRates}
      />
    </div>
  );
}
