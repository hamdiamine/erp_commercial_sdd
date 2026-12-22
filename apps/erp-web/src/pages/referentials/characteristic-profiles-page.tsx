import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import { useVocabulariesByTypeCodeQuery } from "../../features/referentials/catalog-hooks.js";
import {
  useCharacteristicProfilesQuery,
  useCreateCharacteristicProfileMutation,
  useResolveCharacteristicProfileQuery,
  useUpdateCharacteristicProfileMutation,
  useUpdateCharacteristicProfileStatusMutation
} from "../../features/referentials/characteristic-profiles-hooks.js";
import {
  useVocabularyChildrenQuery,
  useVocabularyTypesQuery
} from "../../features/referentials/vocabularies-hooks.js";
import type {
  ActiveStatus,
  CharacteristicProfile,
  CharacteristicProfileLineInput
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

interface EditableLine {
  localKey: string;
  type_caracteristique_id: string;
  saisie_libre: boolean;
  type_vocabulaire_id: string;
  obligatoire: boolean;
  ordre_affichage: number;
  unite_affichage: string;
  inclure_designation_pdf: boolean;
}

function makeLocalKey(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function CharacteristicProfilesPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";
  const { hasAnyPermission } = usePermissions();
  const canManage = hasAnyPermission([
    "products:manage",
    "referentials.characteristic_profiles.write"
  ]);

  // Filter state
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("");
  const [brandFilter, setBrandFilter] = React.useState("");
  const [modelFilter, setModelFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<ActiveStatus | "">("");
  const [page, setPage] = React.useState(1);

  // Sheet form state
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingProfile, setEditingProfile] = React.useState<CharacteristicProfile | null>(null);
  const [formTypeArticleId, setFormTypeArticleId] = React.useState("");
  const [formMarqueId, setFormMarqueId] = React.useState("");
  const [formModeleId, setFormModeleId] = React.useState("");
  const [formHeriterParent, setFormHeriterParent] = React.useState(true);
  const [formLines, setFormLines] = React.useState<EditableLine[]>([]);
  const [showPreview, setShowPreview] = React.useState(false);
  const [apiError, setApiError] = React.useState<string | null>(null);

  // Reference data
  const articleTypesQuery = useVocabulariesByTypeCodeQuery("TYPE_ARTICLE");
  const allBrandsQuery = useVocabulariesByTypeCodeQuery("MARQUE");
  const allModelsQuery = useVocabulariesByTypeCodeQuery("MODELE");
  const charTypesQuery = useVocabulariesByTypeCodeQuery("TYPE_CARACTERISTIQUE");
  const vocabTypesQuery = useVocabularyTypesQuery();

  // Filter cascade children
  const filterBrandChildrenQuery = useVocabularyChildrenQuery(typeFilter || null, {
    typeCode: "MARQUE",
    statut: "ACTIF"
  });
  const filterModelChildrenQuery = useVocabularyChildrenQuery(brandFilter || null, {
    typeCode: "MODELE",
    statut: "ACTIF"
  });

  // Form cascade children
  const formBrandChildrenQuery = useVocabularyChildrenQuery(formTypeArticleId || null, {
    typeCode: "MARQUE",
    statut: "ACTIF"
  });
  const formModelChildrenQuery = useVocabularyChildrenQuery(formMarqueId || null, {
    typeCode: "MODELE",
    statut: "ACTIF"
  });

  // Profiles list query
  const profilesQuery = useCharacteristicProfilesQuery({
    ...(typeFilter ? { typeArticleId: typeFilter } : {}),
    ...(brandFilter ? { marqueId: brandFilter } : {}),
    ...(modelFilter ? { modeleId: modelFilter } : {}),
    ...(statusFilter ? { statut: statusFilter } : {}),
    ...(search.trim() ? { q: search.trim() } : {}),
    page,
    limit: 20
  });

  // Real-time preview of resolved profile
  const previewQuery = useResolveCharacteristicProfileQuery({
    typeArticleId: formTypeArticleId || null,
    marqueId: formMarqueId || null,
    modeleId: formMarqueId && formModeleId ? formModeleId : null,
    enabled: sheetOpen && showPreview && Boolean(formTypeArticleId)
  });

  const createMut = useCreateCharacteristicProfileMutation();
  const updateMut = useUpdateCharacteristicProfileMutation();
  const statusMut = useUpdateCharacteristicProfileStatusMutation();

  const activeArticleTypes = React.useMemo(
    () => (articleTypesQuery.data ?? []).filter((v) => v.statut === "ACTIF"),
    [articleTypesQuery.data]
  );

  const activeCharTypes = React.useMemo(
    () => (charTypesQuery.data ?? []).filter((v) => v.statut === "ACTIF"),
    [charTypesQuery.data]
  );

  const filterBrandOptions = React.useMemo(() => {
    if (typeFilter && (filterBrandChildrenQuery.data?.length ?? 0) > 0) {
      return filterBrandChildrenQuery.data ?? [];
    }
    return (allBrandsQuery.data ?? []).filter((v) => v.statut === "ACTIF");
  }, [typeFilter, filterBrandChildrenQuery.data, allBrandsQuery.data]);

  const filterModelOptions = React.useMemo(() => {
    if (!brandFilter) return [];
    if ((filterModelChildrenQuery.data?.length ?? 0) > 0) {
      return filterModelChildrenQuery.data ?? [];
    }
    return (allModelsQuery.data ?? []).filter((v) => v.statut === "ACTIF");
  }, [brandFilter, filterModelChildrenQuery.data, allModelsQuery.data]);

  const formBrandOptions = React.useMemo(() => {
    if (formTypeArticleId && (formBrandChildrenQuery.data?.length ?? 0) > 0) {
      return formBrandChildrenQuery.data ?? [];
    }
    return (allBrandsQuery.data ?? []).filter(
      (v) => v.statut === "ACTIF" || v.id === editingProfile?.marque_id
    );
  }, [formTypeArticleId, formBrandChildrenQuery.data, allBrandsQuery.data, editingProfile?.marque_id]);

  const formModelOptions = React.useMemo(() => {
    if (!formMarqueId) return [];
    return formModelChildrenQuery.data ?? [];
  }, [formMarqueId, formModelChildrenQuery.data]);

  const vocabLabel = (item: { code: string; libelle_fr: string; libelle_ar: string | null }) =>
    `${item.code} — ${isArabic && item.libelle_ar ? item.libelle_ar : item.libelle_fr}`;

  const resolveErrorMessage = (error: unknown): string => {
    if (error instanceof ApiError) {
      return t(`errors:api.${error.code}`, {
        defaultValue: error.message || t("errors:api.UNKNOWN")
      });
    }
    return t("errors:api.UNKNOWN");
  };

  const openCreate = () => {
    setEditingProfile(null);
    setFormTypeArticleId(activeArticleTypes[0]?.id ?? "");
    setFormMarqueId("");
    setFormModeleId("");
    setFormHeriterParent(true);
    setFormLines([]);
    setShowPreview(false);
    setApiError(null);
    setSheetOpen(true);
  };

  const openEdit = (profile: CharacteristicProfile) => {
    setEditingProfile(profile);
    setFormTypeArticleId(profile.type_article_id);
    setFormMarqueId(profile.marque_id ?? "");
    setFormModeleId(profile.modele_id ?? "");
    setFormHeriterParent(profile.heriter_parent);
    setFormLines(
      profile.lignes.map((line) => ({
        localKey: line.id,
        type_caracteristique_id: line.type_caracteristique_id,
        saisie_libre: line.saisie_libre,
        type_vocabulaire_id: line.type_vocabulaire_id ?? "",
        obligatoire: line.obligatoire,
        ordre_affichage: line.ordre_affichage,
        unite_affichage: line.unite_affichage ?? "",
        inclure_designation_pdf: line.inclure_designation_pdf
      }))
    );
    setShowPreview(false);
    setApiError(null);
    setSheetOpen(true);
  };

  const handleAddLine = () => {
    const nextOrder =
      formLines.length === 0
        ? 10
        : Math.max(...formLines.map((l) => l.ordre_affichage)) + 10;
    setFormLines((prev) => [
      ...prev,
      {
        localKey: makeLocalKey(),
        type_caracteristique_id: "",
        saisie_libre: true,
        type_vocabulaire_id: "",
        obligatoire: false,
        ordre_affichage: nextOrder,
        unite_affichage: "",
        inclure_designation_pdf: false
      }
    ]);
  };

  const handleUpdateLine = (localKey: string, patch: Partial<EditableLine>) => {
    setFormLines((prev) =>
      prev.map((line) => {
        if (line.localKey !== localKey) return line;
        const next = { ...line, ...patch };
        if (patch.saisie_libre === true) {
          next.type_vocabulaire_id = "";
        }
        return next;
      })
    );
  };

  const handleRemoveLine = (localKey: string) => {
    setFormLines((prev) => prev.filter((l) => l.localKey !== localKey));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    if (!formTypeArticleId) {
      setApiError(t("errors:validation.required"));
      return;
    }

    const mappedLines: CharacteristicProfileLineInput[] = [];
    for (const line of formLines) {
      if (!line.type_caracteristique_id) {
        setApiError(t("errors:validation.required"));
        return;
      }
      if (!line.saisie_libre && !line.type_vocabulaire_id) {
        setApiError(t("errors:api.ERR-CHAR-PROF-VOCAB-TYPE-REQUIRED"));
        return;
      }
      mappedLines.push({
        type_caracteristique_id: line.type_caracteristique_id,
        saisie_libre: line.saisie_libre,
        type_vocabulaire_id: line.saisie_libre ? null : line.type_vocabulaire_id,
        obligatoire: line.obligatoire,
        ordre_affichage: Number.isFinite(line.ordre_affichage) ? line.ordre_affichage : 0,
        unite_affichage: line.unite_affichage.trim() || null,
        inclure_designation_pdf: line.inclure_designation_pdf
      });
    }

    try {
      if (editingProfile) {
        await updateMut.mutateAsync({
          id: editingProfile.id,
          type_article_id: formTypeArticleId,
          marque_id: formMarqueId || null,
          modele_id: formMarqueId && formModeleId ? formModeleId : null,
          heriter_parent: formHeriterParent,
          lignes: mappedLines,
          version_lock: editingProfile.version_lock
        });
        toast.success(t("referentials:characteristicProfiles.toasts.updated"));
      } else {
        await createMut.mutateAsync({
          type_article_id: formTypeArticleId,
          marque_id: formMarqueId || null,
          modele_id: formMarqueId && formModeleId ? formModeleId : null,
          heriter_parent: formHeriterParent,
          lignes: mappedLines
        });
        toast.success(t("referentials:characteristicProfiles.toasts.created"));
      }
      setSheetOpen(false);
    } catch (error) {
      setApiError(resolveErrorMessage(error));
    }
  };

  const handleToggleStatus = async (profile: CharacteristicProfile) => {
    const nextStatut: ActiveStatus = profile.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMut.mutateAsync({
        id: profile.id,
        statut: nextStatut,
        version_lock: profile.version_lock
      });
      toast.success(t("referentials:characteristicProfiles.toasts.statusUpdated"));
    } catch (error) {
      toast.error(resolveErrorMessage(error));
    }
  };

  const isSubmitting = createMut.isPending || updateMut.isPending;
  const profiles = profilesQuery.data?.data ?? [];
  const meta = profilesQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("referentials:characteristicProfiles.title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("referentials:characteristicProfiles.subtitle")}
          </p>
        </div>
        {canManage && (
          <Button type="button" onClick={openCreate}>
            <Plus className="me-1.5 h-4 w-4" />
            {t("referentials:characteristicProfiles.newButton")}
          </Button>
        )}
      </div>

      {/* Filters bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("referentials:characteristicProfiles.searchPlaceholder")}
                className="ps-9"
              />
            </div>

            <select
              aria-label={t("referentials:characteristicProfiles.fields.typeArticle")}
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setBrandFilter("");
                setModelFilter("");
                setPage(1);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:characteristicProfiles.allTypes")}</option>
              {activeArticleTypes.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {vocabLabel(tp)}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:characteristicProfiles.fields.marque")}
              value={brandFilter}
              onChange={(e) => {
                setBrandFilter(e.target.value);
                setModelFilter("");
                setPage(1);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:characteristicProfiles.allBrands")}</option>
              {filterBrandOptions.map((b) => (
                <option key={b.id} value={b.id}>
                  {vocabLabel(b)}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:characteristicProfiles.fields.modele")}
              value={modelFilter}
              disabled={!brandFilter}
              onChange={(e) => {
                setModelFilter(e.target.value);
                setPage(1);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <option value="">{t("referentials:characteristicProfiles.allModels")}</option>
              {filterModelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {vocabLabel(m)}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:characteristicProfiles.columns.statut")}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as ActiveStatus | "");
                setPage(1);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:characteristicProfiles.allStatuses")}</option>
              <option value="ACTIF">
                {t("referentials:characteristicProfiles.status.ACTIF")}
              </option>
              <option value="INACTIF">
                {t("referentials:characteristicProfiles.status.INACTIF")}
              </option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {profilesQuery.isLoading ? (
            <div className="space-y-2 p-6">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-10 w-full" />
              ))}
            </div>
          ) : profilesQuery.isError ? (
            <div className="p-6">
              <ErrorState onRetry={() => void profilesQuery.refetch()} />
            </div>
          ) : profiles.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={t("referentials:characteristicProfiles.emptyTitle")}
                description={t("referentials:characteristicProfiles.emptyDescription")}
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start">
                        {t("referentials:characteristicProfiles.columns.typeArticle")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("referentials:characteristicProfiles.columns.marque")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("referentials:characteristicProfiles.columns.modele")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("referentials:characteristicProfiles.columns.inheritance")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("referentials:characteristicProfiles.columns.linesCount")}
                      </TableHead>
                      <TableHead className="text-start">
                        {t("referentials:characteristicProfiles.columns.statut")}
                      </TableHead>
                      <TableHead className="text-end">
                        {t("referentials:characteristicProfiles.columns.actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {profiles.map((profile) => {
                      const hasParentLevel = Boolean(profile.marque_id || profile.modele_id);
                      return (
                        <TableRow key={profile.id}>
                          <TableCell className="font-medium">
                            {vocabLabel(profile.type_article)}
                          </TableCell>
                          <TableCell>
                            {profile.marque ? (
                              vocabLabel(profile.marque)
                            ) : (
                              <span className="italic text-muted-foreground">
                                {t("referentials:characteristicProfiles.anyBrand")}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            {profile.modele ? (
                              vocabLabel(profile.modele)
                            ) : (
                              <span className="italic text-muted-foreground">
                                {t("referentials:characteristicProfiles.anyModel")}
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            {!hasParentLevel ? (
                              <Badge variant="outline">
                                {t("referentials:characteristicProfiles.inheritance.rootLevel")}
                              </Badge>
                            ) : profile.heriter_parent ? (
                              <Badge variant="secondary">
                                {t("referentials:characteristicProfiles.inheritance.inherits")}
                              </Badge>
                            ) : (
                              <Badge variant="warning">
                                {t("referentials:characteristicProfiles.inheritance.replaces")}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-end">
                            <span dir="ltr" className="font-mono tabular-nums">
                              {profile.lignes_count}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant={profile.statut === "ACTIF" ? "success" : "secondary"}>
                              {t(`referentials:characteristicProfiles.status.${profile.statut}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-end">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => openEdit(profile)}
                              >
                                <Pencil className="me-1 h-3.5 w-3.5" />
                                {t("referentials:characteristicProfiles.actions.edit")}
                              </Button>
                              {canManage && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={statusMut.isPending}
                                  onClick={() => void handleToggleStatus(profile)}
                                >
                                  <Power className="me-1 h-3.5 w-3.5" />
                                  {profile.statut === "ACTIF"
                                    ? t("referentials:characteristicProfiles.actions.deactivate")
                                    : t("referentials:characteristicProfiles.actions.activate")}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {meta && meta.total_pages > 1 && (
                <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
                  <span className="text-muted-foreground">
                    {t("common:states.pagination", {
                      page: meta.page,
                      totalPages: meta.total_pages,
                      total: meta.total
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      {t("common:actions.previous")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= meta.total_pages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      {t("common:actions.next")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Master-Detail Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="end"
          closeLabel={t("common:actions.close")}
          className="w-full overflow-y-auto sm:max-w-3xl"
        >
          <SheetHeader>
            <SheetTitle>
              {editingProfile
                ? t("referentials:characteristicProfiles.editTitle")
                : t("referentials:characteristicProfiles.createTitle")}
            </SheetTitle>
            {!canManage && (
              <SheetDescription>
                {t("referentials:characteristicProfiles.readOnlyNotice")}
              </SheetDescription>
            )}
          </SheetHeader>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-6">
            {apiError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {apiError}
              </div>
            )}

            {/* Header axes */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="cp-type-article" required>
                  {t("referentials:characteristicProfiles.fields.typeArticle")}
                </Label>
                <select
                  id="cp-type-article"
                  value={formTypeArticleId}
                  disabled={!canManage || isSubmitting}
                  aria-required="true"
                  onChange={(e) => {
                    setFormTypeArticleId(e.target.value);
                    setFormMarqueId("");
                    setFormModeleId("");
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="">
                    {t("referentials:characteristicProfiles.fields.typeArticlePlaceholder")}
                  </option>
                  {activeArticleTypes.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {vocabLabel(tp)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cp-marque">
                  {t("referentials:characteristicProfiles.fields.marque")}
                </Label>
                <select
                  id="cp-marque"
                  value={formMarqueId}
                  disabled={!canManage || isSubmitting || !formTypeArticleId}
                  onChange={(e) => {
                    setFormMarqueId(e.target.value);
                    setFormModeleId("");
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="">
                    {t("referentials:characteristicProfiles.fields.marquePlaceholder")}
                  </option>
                  {formBrandOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {vocabLabel(b)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cp-modele">
                  {t("referentials:characteristicProfiles.fields.modele")}
                </Label>
                <select
                  id="cp-modele"
                  value={formModeleId}
                  disabled={!canManage || isSubmitting || !formMarqueId}
                  onChange={(e) => setFormModeleId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="">
                    {t("referentials:characteristicProfiles.fields.modelePlaceholder")}
                  </option>
                  {formModelOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {vocabLabel(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Inherit switch (visible when brand or model is selected) */}
            {(formMarqueId || formModeleId) && (
              <div className="flex items-start justify-between gap-4 rounded-md border border-border bg-muted/30 p-3">
                <div className="space-y-0.5">
                  <Label htmlFor="cp-heriter" className="cursor-pointer text-sm font-medium">
                    {t("referentials:characteristicProfiles.fields.heriterParent")}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {t("referentials:characteristicProfiles.fields.heriterParentHint")}
                  </p>
                </div>
                <Switch
                  id="cp-heriter"
                  checked={formHeriterParent}
                  onCheckedChange={setFormHeriterParent}
                  disabled={!canManage || isSubmitting}
                />
              </div>
            )}

            <Separator />

            {/* Dynamic lines grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  {t("referentials:characteristicProfiles.lines.title")}
                </h3>
                {canManage && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={handleAddLine}
                  >
                    <Plus className="me-1 h-3.5 w-3.5" />
                    {t("referentials:characteristicProfiles.lines.addLine")}
                  </Button>
                )}
              </div>

              {formLines.length === 0 ? (
                <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  {t("referentials:characteristicProfiles.lines.empty")}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[180px] text-start">
                          <Label required className="text-xs font-medium">
                            {t("referentials:characteristicProfiles.lines.typeCaracteristique")}
                          </Label>
                        </TableHead>
                        <TableHead className="text-center">
                          {t("referentials:characteristicProfiles.lines.saisieLibre")}
                        </TableHead>
                        <TableHead className="min-w-[160px] text-start">
                          <Label
                            required={formLines.some((l) => !l.saisie_libre)}
                            className="text-xs font-medium"
                          >
                            {t("referentials:characteristicProfiles.lines.typeVocabulaire")}
                          </Label>
                        </TableHead>
                        <TableHead className="text-center">
                          {t("referentials:characteristicProfiles.lines.obligatoire")}
                        </TableHead>
                        <TableHead className="w-24 text-start">
                          {t("referentials:characteristicProfiles.lines.unite")}
                        </TableHead>
                        <TableHead className="w-20 text-start">
                          {t("referentials:characteristicProfiles.lines.ordre")}
                        </TableHead>
                        <TableHead className="text-center">
                          {t("referentials:characteristicProfiles.lines.inclurePdf")}
                        </TableHead>
                        {canManage && <TableHead className="w-10" />}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {formLines.map((line) => (
                        <TableRow key={line.localKey}>
                          <TableCell>
                            <select
                              aria-label={t(
                                "referentials:characteristicProfiles.lines.typeCaracteristique"
                              )}
                              aria-required="true"
                              disabled={!canManage || isSubmitting}
                              value={line.type_caracteristique_id}
                              onChange={(e) =>
                                handleUpdateLine(line.localKey, {
                                  type_caracteristique_id: e.target.value
                                })
                              }
                              className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                            >
                              <option value="">
                                {t(
                                  "referentials:characteristicProfiles.lines.typeCaracteristiquePlaceholder"
                                )}
                              </option>
                              {activeCharTypes.map((ct) => (
                                <option key={ct.id} value={ct.id}>
                                  {vocabLabel(ct)}
                                </option>
                              ))}
                            </select>
                          </TableCell>
                          <TableCell className="text-center">
                            <Switch
                              checked={line.saisie_libre}
                              disabled={!canManage || isSubmitting}
                              onCheckedChange={(checked) =>
                                handleUpdateLine(line.localKey, { saisie_libre: checked })
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <select
                              aria-label={t(
                                "referentials:characteristicProfiles.lines.typeVocabulaire"
                              )}
                              aria-required={!line.saisie_libre}
                              disabled={!canManage || isSubmitting || line.saisie_libre}
                              value={line.type_vocabulaire_id}
                              onChange={(e) =>
                                handleUpdateLine(line.localKey, {
                                  type_vocabulaire_id: e.target.value
                                })
                              }
                              className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                            >
                              <option value="">
                                {t(
                                  "referentials:characteristicProfiles.lines.typeVocabulairePlaceholder"
                                )}
                              </option>
                              {(vocabTypesQuery.data ?? []).map((vt) => (
                                <option key={vt.id} value={vt.id}>
                                  {vt.code} — {isArabic && vt.libelle_ar ? vt.libelle_ar : vt.libelle_fr}
                                </option>
                              ))}
                            </select>
                          </TableCell>
                          <TableCell className="text-center">
                            <Switch
                              checked={line.obligatoire}
                              disabled={!canManage || isSubmitting}
                              onCheckedChange={(checked) =>
                                handleUpdateLine(line.localKey, { obligatoire: checked })
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              dir="ltr"
                              value={line.unite_affichage}
                              disabled={!canManage || isSubmitting}
                              maxLength={20}
                              onChange={(e) =>
                                handleUpdateLine(line.localKey, {
                                  unite_affichage: e.target.value
                                })
                              }
                              className="h-8 text-xs"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={0}
                              dir="ltr"
                              value={line.ordre_affichage}
                              disabled={!canManage || isSubmitting}
                              onChange={(e) =>
                                handleUpdateLine(line.localKey, {
                                  ordre_affichage: Number(e.target.value) || 0
                                })
                              }
                              className="h-8 text-xs tabular-nums"
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <Switch
                              checked={line.inclure_designation_pdf}
                              disabled={!canManage || isSubmitting}
                              onCheckedChange={(checked) =>
                                handleUpdateLine(line.localKey, {
                                  inclure_designation_pdf: checked
                                })
                              }
                            />
                          </TableCell>
                          {canManage && (
                            <TableCell>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                aria-label={t(
                                  "referentials:characteristicProfiles.lines.removeLine"
                                )}
                                onClick={() => handleRemoveLine(line.localKey)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            {/* Collapsible merged preview */}
            {formTypeArticleId && (
              <div className="rounded-md border border-border bg-muted/20 p-3">
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="flex w-full items-center justify-between text-sm font-medium text-foreground"
                >
                  <span className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-muted-foreground" />
                    {t("referentials:characteristicProfiles.preview.title")}
                  </span>
                  {showPreview ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>

                {showPreview && (
                  <div className="mt-3 space-y-2">
                    {previewQuery.isLoading ? (
                      <p className="text-xs text-muted-foreground">
                        {t("common:states.loading")}
                      </p>
                    ) : (previewQuery.data?.lignes.length ?? 0) === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {t("referentials:characteristicProfiles.preview.empty")}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {previewQuery.data?.lignes.map((rl) => (
                          <div
                            key={rl.type_caracteristique_id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-background px-3 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span dir="ltr" className="font-mono text-muted-foreground tabular-nums">
                                #{rl.ordre_affichage}
                              </span>
                              <span className="font-medium">
                                {vocabLabel(rl.type_caracteristique)}
                              </span>
                              {rl.unite_affichage && (
                                <span dir="ltr" className="text-muted-foreground">
                                  ({rl.unite_affichage})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline">
                                {t(
                                  `referentials:characteristicProfiles.preview.sourceLevel.${rl.source_level}`
                                )}
                              </Badge>
                              <Badge variant={rl.saisie_libre ? "secondary" : "default"}>
                                {rl.saisie_libre
                                  ? t("referentials:characteristicProfiles.preview.freeText")
                                  : t("referentials:characteristicProfiles.preview.vocabList")}
                              </Badge>
                              {rl.obligatoire && (
                                <Badge variant="danger">
                                  {t("referentials:characteristicProfiles.preview.requiredBadge")}
                                </Badge>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <RequiredFieldsLegend />

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => setSheetOpen(false)}
              >
                {t("common:actions.cancel")}
              </Button>
              {canManage && (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? t("common:actions.saving") : t("common:actions.save")}
                </Button>
              )}
            </div>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
