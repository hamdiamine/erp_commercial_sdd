import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Power,
  Search
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Separator,
  Skeleton,
  Textarea,
  cn
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import { Can } from "../../features/auth/can.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  useCreateSectorMutation,
  useEntityTypeVocabulariesQuery,
  useSectorsListQuery,
  useSectorsTreeQuery,
  useUpdateSectorMutation,
  useUpdateSectorStatusMutation
} from "../../features/referentials/sectors-hooks.js";
import type {
  ActiveStatus,
  SectorZone,
  SectorZoneTreeNode
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const sectorFormSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,20}$/),
  type_entite_id: z.string().uuid(),
  libelle_fr: z.string().trim().min(3).max(120),
  libelle_ar: z.string().trim().max(120).optional(),
  parent_id: z.string().optional(),
  responsable_user_id: z
    .string()
    .trim()
    .refine((val) => val === "" || UUID_REGEX.test(val))
    .optional(),
  description: z.string().trim().max(2000).optional()
});

type SectorFormValues = z.infer<typeof sectorFormSchema>;

type PanelMode =
  | { kind: "idle" }
  | { kind: "create"; parentNode: SectorZone | null }
  | { kind: "edit"; sectorId: string; snapshot: SectorZone };

function flattenTreeNodes(nodes: readonly SectorZoneTreeNode[]): SectorZone[] {
  const result: SectorZone[] = [];
  const walk = (list: readonly SectorZoneTreeNode[]) => {
    for (const node of list) {
      result.push(node);
      if (node.children.length > 0) {
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return result;
}

function findNodeInTree(
  nodes: readonly SectorZoneTreeNode[],
  id: string
): SectorZoneTreeNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children.length > 0) {
      const found = findNodeInTree(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

function collectAllNodeIds(nodes: readonly SectorZoneTreeNode[]): string[] {
  const ids: string[] = [];
  const walk = (list: readonly SectorZoneTreeNode[]) => {
    for (const node of list) {
      ids.push(node.id);
      if (node.children.length > 0) {
        walk(node.children);
      }
    }
  };
  walk(nodes);
  return ids;
}

function SectorTreeRow({
  node,
  selectedId,
  expandedIds,
  isArabic,
  onToggleExpand,
  onSelect,
  onAddChild
}: {
  node: SectorZoneTreeNode;
  selectedId: string | null;
  expandedIds: ReadonlySet<string>;
  isArabic: boolean;
  onToggleExpand: (id: string) => void;
  onSelect: (node: SectorZoneTreeNode) => void;
  onAddChild: (node: SectorZoneTreeNode) => void;
}) {
  const { t } = useTranslation("referentials");
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedId === node.id;

  const displayLabel = isArabic && node.libelle_ar ? node.libelle_ar : node.libelle_fr;
  const displayTypeLabel =
    isArabic && node.type_entite.libelle_ar
      ? node.type_entite.libelle_ar
      : node.type_entite.libelle_fr;

  return (
    <div className="space-y-1">
      <div
        role="treeitem"
        aria-selected={isSelected}
        aria-expanded={hasChildren ? isExpanded : undefined}
        onClick={() => onSelect(node)}
        className={cn(
          "group flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 transition-colors",
          isSelected
            ? "border-primary/40 bg-primary/10 text-foreground"
            : "border-transparent hover:bg-muted/70"
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(node.id);
              }}
              aria-label={isExpanded ? t("sectors.collapseAll") : t("sectors.expandAll")}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              )}
            </button>
          ) : (
            <span className="inline-block h-6 w-6 shrink-0" aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(node);
            }}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              dir="ltr"
              className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-foreground"
            >
              {node.code}
            </span>
            <span className="truncate text-sm font-medium text-foreground">{displayLabel}</span>
            <Badge variant="info" className="text-[11px]">
              {displayTypeLabel}
            </Badge>
            <Badge
              variant={node.statut === "ACTIF" ? "success" : "secondary"}
              className="text-[11px]"
            >
              {t(`sectors.status.${node.statut}`)}
            </Badge>
          </button>
        </div>

        <Can permission="sectors:manage">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 px-2 text-xs text-muted-foreground hover:text-primary"
            onClick={(e) => {
              e.stopPropagation();
              onAddChild(node);
            }}
          >
            {t("sectors.addChildButton")}
          </Button>
        </Can>
      </div>

      {hasChildren && isExpanded && (
        <div role="group" className="ms-4 space-y-1 border-s border-border ps-3">
          {node.children.map((child) => (
            <SectorTreeRow
              key={child.id}
              node={child}
              selectedId={selectedId}
              expandedIds={expandedIds}
              isArabic={isArabic}
              onToggleExpand={onToggleExpand}
              onSelect={onSelect}
              onAddChild={onAddChild}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function SectorsPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("sectors:manage");

  // TreeView filters (NO gouvernorat filter per SDD spec)
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<ActiveStatus | "">("");

  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(() => new Set());
  const [hasAutoExpanded, setHasAutoExpanded] = React.useState(false);
  const [panelMode, setPanelMode] = React.useState<PanelMode>({ kind: "idle" });
  const [statusDialogOpen, setStatusDialogOpen] = React.useState(false);

  const treeQuery = useSectorsTreeQuery({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(typeFilter ? { type_entite_id: typeFilter } : {}),
    ...(statusFilter ? { statut: statusFilter } : {})
  });
  const allSectorsQuery = useSectorsListQuery();
  const entityTypesQuery = useEntityTypeVocabulariesQuery();

  const createMutation = useCreateSectorMutation();
  const updateMutation = useUpdateSectorMutation();
  const updateStatusMutation = useUpdateSectorStatusMutation();

  const treeNodes = React.useMemo(() => treeQuery.data ?? [], [treeQuery.data]);
  const allSectors = React.useMemo(() => {
    if (allSectorsQuery.data && allSectorsQuery.data.length > 0) {
      return allSectorsQuery.data;
    }
    return flattenTreeNodes(treeNodes);
  }, [allSectorsQuery.data, treeNodes]);
  const entityTypes = React.useMemo(() => entityTypesQuery.data ?? [], [entityTypesQuery.data]);

  const activeEntityTypes = React.useMemo(
    () => entityTypes.filter((v) => v.statut === "ACTIF"),
    [entityTypes]
  );

  // Auto-expand tree on initial load or when filters are applied
  React.useEffect(() => {
    if (treeNodes.length === 0) return;
    if (!hasAutoExpanded || search.trim() || typeFilter || statusFilter) {
      setExpandedIds(new Set(collectAllNodeIds(treeNodes)));
      setHasAutoExpanded(true);
    }
  }, [treeNodes, hasAutoExpanded, search, typeFilter, statusFilter]);

  const selectedSector: SectorZone | null = React.useMemo(() => {
    if (panelMode.kind !== "edit") return null;
    return (
      allSectors.find((s) => s.id === panelMode.sectorId) ??
      findNodeInTree(treeNodes, panelMode.sectorId) ??
      panelMode.snapshot
    );
  }, [panelMode, allSectors, treeNodes]);

  // Exclude self and all descendants from parent selector using materialized `path`
  const availableParentOptions = React.useMemo(() => {
    if (panelMode.kind !== "edit" || !selectedSector) {
      return allSectors;
    }
    const selfSegment = `/${selectedSector.id}/`;
    return allSectors.filter(
      (candidate) =>
        candidate.id !== selectedSector.id && !(candidate.path ?? "").includes(selfSegment)
    );
  }, [allSectors, panelMode.kind, selectedSector]);

  const selectableEntityTypes = React.useMemo(() => {
    if (
      panelMode.kind === "edit" &&
      selectedSector &&
      !activeEntityTypes.some((v) => v.id === selectedSector.type_entite_id)
    ) {
      const current = entityTypes.find((v) => v.id === selectedSector.type_entite_id);
      return current ? [current, ...activeEntityTypes] : activeEntityTypes;
    }
    return activeEntityTypes;
  }, [activeEntityTypes, entityTypes, panelMode.kind, selectedSector]);

  const form = useForm<SectorFormValues>({
    resolver: zodResolver(sectorFormSchema),
    defaultValues: {
      code: "",
      type_entite_id: "",
      libelle_fr: "",
      libelle_ar: "",
      parent_id: "",
      responsable_user_id: "",
      description: ""
    }
  });

  React.useEffect(() => {
    if (panelMode.kind === "create") {
      form.reset({
        code: "",
        type_entite_id: activeEntityTypes[0]?.id ?? "",
        libelle_fr: "",
        libelle_ar: "",
        parent_id: panelMode.parentNode?.id ?? "",
        responsable_user_id: "",
        description: ""
      });
    } else if (panelMode.kind === "edit" && selectedSector) {
      form.reset({
        code: selectedSector.code,
        type_entite_id: selectedSector.type_entite_id,
        libelle_fr: selectedSector.libelle_fr,
        libelle_ar: selectedSector.libelle_ar ?? "",
        parent_id: selectedSector.parent_id ?? "",
        responsable_user_id: selectedSector.responsable_user_id ?? "",
        description: selectedSector.description ?? ""
      });
    }
  }, [panelMode, selectedSector, activeEntityTypes, form]);

  const resolveErrorMessage = (error: unknown): string => {
    if (error instanceof ApiError) {
      return t(`errors:api.${error.code}`, { defaultValue: t("errors:api.UNKNOWN") });
    }
    return t("errors:api.UNKNOWN");
  };

  const handleToggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandedIds(new Set(collectAllNodeIds(treeNodes)));
  };

  const handleCollapseAll = () => {
    setExpandedIds(new Set());
  };

  const handleStartCreateRoot = () => {
    setPanelMode({ kind: "create", parentNode: null });
  };

  const handleStartCreateChild = (parentNode: SectorZoneTreeNode) => {
    setExpandedIds((prev) => new Set(prev).add(parentNode.id));
    setPanelMode({ kind: "create", parentNode });
  };

  const handleSelectNode = (node: SectorZoneTreeNode) => {
    setPanelMode({ kind: "edit", sectorId: node.id, snapshot: node });
  };

  const handleCancel = () => {
    if (panelMode.kind === "edit" && selectedSector) {
      form.reset({
        code: selectedSector.code,
        type_entite_id: selectedSector.type_entite_id,
        libelle_fr: selectedSector.libelle_fr,
        libelle_ar: selectedSector.libelle_ar ?? "",
        parent_id: selectedSector.parent_id ?? "",
        responsable_user_id: selectedSector.responsable_user_id ?? "",
        description: selectedSector.description ?? ""
      });
      return;
    }
    setPanelMode({ kind: "idle" });
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (!canManage) return;

    const normalizedParentId = values.parent_id && values.parent_id.length > 0 ? values.parent_id : null;
    const normalizedResponsableId =
      values.responsable_user_id && values.responsable_user_id.trim().length > 0
        ? values.responsable_user_id.trim()
        : null;
    const normalizedLibelleAr =
      values.libelle_ar && values.libelle_ar.trim().length > 0 ? values.libelle_ar.trim() : null;
    const normalizedDescription =
      values.description && values.description.trim().length > 0 ? values.description.trim() : null;

    try {
      if (panelMode.kind === "create") {
        const created = await createMutation.mutateAsync({
          code: values.code.trim().toUpperCase(),
          type_entite_id: values.type_entite_id,
          libelle_fr: values.libelle_fr.trim(),
          libelle_ar: normalizedLibelleAr,
          parent_id: normalizedParentId,
          responsable_user_id: normalizedResponsableId,
          description: normalizedDescription
        });
        toast.success(t("referentials:sectors.toasts.created"));
        if (created.parent_id) {
          setExpandedIds((prev) => new Set(prev).add(created.parent_id!));
        }
        setPanelMode({ kind: "edit", sectorId: created.id, snapshot: created });
      } else if (panelMode.kind === "edit" && selectedSector) {
        const updated = await updateMutation.mutateAsync({
          id: selectedSector.id,
          ...(!selectedSector.is_code_immutable ? { code: values.code.trim().toUpperCase() } : {}),
          type_entite_id: values.type_entite_id,
          libelle_fr: values.libelle_fr.trim(),
          libelle_ar: normalizedLibelleAr,
          parent_id: normalizedParentId,
          responsable_user_id: normalizedResponsableId,
          description: normalizedDescription,
          version_lock: selectedSector.version_lock
        });
        toast.success(t("referentials:sectors.toasts.updated"));
        if (updated.parent_id) {
          setExpandedIds((prev) => new Set(prev).add(updated.parent_id!));
        }
      }
    } catch (error) {
      toast.error(resolveErrorMessage(error));
    }
  });

  const handleConfirmToggleStatus = async () => {
    if (!selectedSector || !canManage) return;
    const nextStatus: ActiveStatus = selectedSector.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await updateStatusMutation.mutateAsync({
        id: selectedSector.id,
        statut: nextStatus,
        version_lock: selectedSector.version_lock
      });
      toast.success(t("referentials:sectors.toasts.statusUpdated"));
      setStatusDialogOpen(false);
    } catch (error) {
      toast.error(resolveErrorMessage(error));
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const isCodeImmutable =
    panelMode.kind === "edit" && Boolean(selectedSector?.is_code_immutable);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Page Header */}
      <div className="space-y-1 text-start">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {t("referentials:sectors.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("referentials:sectors.subtitle")}</p>
      </div>

      {/* Split-View: TreeView (start) + Details Panel (end) */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Start Pane: TreeView */}
        <Card className="lg:col-span-5">
          <CardHeader className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-lg font-medium">
                {t("referentials:sectors.treeTitle")}
              </CardTitle>
              <Can permission="sectors:manage">
                <Button type="button" size="sm" onClick={handleStartCreateRoot} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  <span>{t("referentials:sectors.newRootButton")}</span>
                </Button>
              </Can>
            </div>

            {/* 3 Filters: Search, Dynamic Type d'entité (TYPE_ENTITE), Status */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("referentials:sectors.searchPlaceholder")}
                  className="ps-8"
                  aria-label={t("referentials:sectors.searchPlaceholder")}
                />
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label={t("referentials:sectors.fields.typeEntite")}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">{t("referentials:sectors.allTypes")}</option>
                  {entityTypes.map((vt) => (
                    <option key={vt.id} value={vt.id}>
                      {isArabic && vt.libelle_ar ? vt.libelle_ar : vt.libelle_fr}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as ActiveStatus | "")}
                  aria-label={t("referentials:sectors.fields.statut")}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">{t("referentials:sectors.allStatuses")}</option>
                  <option value="ACTIF">{t("referentials:sectors.status.ACTIF")}</option>
                  <option value="INACTIF">{t("referentials:sectors.status.INACTIF")}</option>
                </select>
              </div>

              {treeNodes.length > 0 && (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-muted-foreground"
                    onClick={handleExpandAll}
                  >
                    {t("referentials:sectors.expandAll")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-muted-foreground"
                    onClick={handleCollapseAll}
                  >
                    {t("referentials:sectors.collapseAll")}
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>

          <Separator />

          <CardContent className="pt-4">
            {treeQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="ms-4 h-9 w-11/12" />
                <Skeleton className="ms-8 h-9 w-10/12" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : treeQuery.isError ? (
              <ErrorState onRetry={() => void treeQuery.refetch()} />
            ) : treeNodes.length === 0 ? (
              <EmptyState
                title={t("referentials:sectors.emptyTitle")}
                description={t("referentials:sectors.emptyDescription")}
                action={
                  canManage ? (
                    <Button type="button" size="sm" onClick={handleStartCreateRoot}>
                      {t("referentials:sectors.newRootButton")}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div role="tree" aria-label={t("referentials:sectors.treeTitle")} className="space-y-1">
                {treeNodes.map((node) => (
                  <SectorTreeRow
                    key={node.id}
                    node={node}
                    selectedId={panelMode.kind === "edit" ? panelMode.sectorId : null}
                    expandedIds={expandedIds}
                    isArabic={isArabic}
                    onToggleExpand={handleToggleExpand}
                    onSelect={handleSelectNode}
                    onAddChild={handleStartCreateChild}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* End Pane: Details Form (Create / Edit) */}
        <Card className="lg:col-span-7">
          {panelMode.kind === "idle" || (panelMode.kind === "edit" && !selectedSector) ? (
            <CardContent className="flex min-h-[380px] items-center justify-center p-6">
              <EmptyState
                title={t("referentials:sectors.selectPromptTitle")}
                description={t("referentials:sectors.selectPromptDescription")}
              />
            </CardContent>
          ) : (
            <>
              <CardHeader className="space-y-1 text-start">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-lg font-medium">
                    {panelMode.kind === "create"
                      ? panelMode.parentNode
                        ? t("referentials:sectors.createChildTitle", {
                            code: panelMode.parentNode.code
                          })
                        : t("referentials:sectors.createRootTitle")
                      : t("referentials:sectors.editTitle", {
                          code: selectedSector?.code ?? ""
                        })}
                  </CardTitle>

                  {panelMode.kind === "edit" && selectedSector && (
                    <Badge variant={selectedSector.statut === "ACTIF" ? "success" : "secondary"}>
                      {t(`referentials:sectors.status.${selectedSector.statut}`)}
                    </Badge>
                  )}
                </div>

                {!canManage && (
                  <CardDescription>{t("referentials:sectors.readOnlyNotice")}</CardDescription>
                )}
              </CardHeader>

              <Separator />

              <CardContent className="pt-6">
                <form onSubmit={onSubmit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {/* Code (LTR isolated) */}
                    <div className="space-y-1.5 text-start">
                      <Label htmlFor="sector-code" required={!isCodeImmutable}>
                        {t("referentials:sectors.fields.code")}
                      </Label>
                      <Input
                        id="sector-code"
                        dir="ltr"
                        className="font-mono tabular-nums"
                        placeholder={t("referentials:sectors.fields.codePlaceholder")}
                        disabled={!canManage || isCodeImmutable}
                        aria-required={!isCodeImmutable}
                        aria-invalid={Boolean(form.formState.errors.code)}
                        {...form.register("code")}
                      />
                      {panelMode.kind === "edit" && selectedSector?.is_code_immutable && (
                        <p className="text-xs text-muted-foreground">
                          {t("referentials:sectors.codeImmutableHint")}
                        </p>
                      )}
                      {form.formState.errors.code && (
                        <p className="text-xs text-destructive">
                          {t("errors:validation.required")}
                        </p>
                      )}
                    </div>

                    {/* Dynamic Type d'entité (TYPE_ENTITE) */}
                    <div className="space-y-1.5 text-start">
                      <Label htmlFor="sector-type-entite" required>
                        {t("referentials:sectors.fields.typeEntite")}
                      </Label>
                      <select
                        id="sector-type-entite"
                        disabled={!canManage || selectableEntityTypes.length === 0}
                        aria-required="true"
                        aria-invalid={Boolean(form.formState.errors.type_entite_id)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                        {...form.register("type_entite_id")}
                      >
                        <option value="">
                          {t("referentials:sectors.typeEntitePlaceholder")}
                        </option>
                        {selectableEntityTypes.map((vt) => (
                          <option key={vt.id} value={vt.id}>
                            {isArabic && vt.libelle_ar ? vt.libelle_ar : vt.libelle_fr}
                          </option>
                        ))}
                      </select>
                      {selectableEntityTypes.length === 0 && !entityTypesQuery.isLoading && (
                        <p className="text-xs text-muted-foreground">
                          {t("referentials:sectors.noEntityTypesHint")}
                        </p>
                      )}
                      {form.formState.errors.type_entite_id && (
                        <p className="text-xs text-destructive">
                          {t("errors:validation.required")}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {/* Libellé FR */}
                    <div className="space-y-1.5 text-start">
                      <Label htmlFor="sector-libelle-fr" required>
                        {t("referentials:sectors.fields.libelleFr")}
                      </Label>
                      <Input
                        id="sector-libelle-fr"
                        placeholder={t("referentials:sectors.fields.libelleFrPlaceholder")}
                        disabled={!canManage}
                        aria-required="true"
                        aria-invalid={Boolean(form.formState.errors.libelle_fr)}
                        {...form.register("libelle_fr")}
                      />
                      {form.formState.errors.libelle_fr && (
                        <p className="text-xs text-destructive">
                          {t("errors:validation.minLength", { min: 3 })}
                        </p>
                      )}
                    </div>

                    {/* Libellé AR (RTL input) */}
                    <div className="space-y-1.5 text-start">
                      <Label htmlFor="sector-libelle-ar">
                        {t("referentials:sectors.fields.libelleAr")}
                      </Label>
                      <Input
                        id="sector-libelle-ar"
                        dir="rtl"
                        placeholder={t("referentials:sectors.fields.libelleArPlaceholder")}
                        disabled={!canManage}
                        {...form.register("libelle_ar")}
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {/* Parent selector (excludes self & descendants) */}
                    <div className="space-y-1.5 text-start">
                      <Label htmlFor="sector-parent">
                        {t("referentials:sectors.fields.parentId")}
                      </Label>
                      <select
                        id="sector-parent"
                        disabled={!canManage}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                        {...form.register("parent_id")}
                      >
                        <option value="">{t("referentials:sectors.noParentOption")}</option>
                        {availableParentOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.code} —{" "}
                            {isArabic && option.libelle_ar ? option.libelle_ar : option.libelle_fr}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Responsable user UUID (optional, LTR isolated) */}
                    <div className="space-y-1.5 text-start">
                      <Label htmlFor="sector-responsable">
                        {t("referentials:sectors.fields.responsableUserId")}
                      </Label>
                      <Input
                        id="sector-responsable"
                        dir="ltr"
                        className="font-mono tabular-nums"
                        placeholder={t("referentials:sectors.fields.responsableUuidPlaceholder")}
                        disabled={!canManage}
                        aria-invalid={Boolean(form.formState.errors.responsable_user_id)}
                        {...form.register("responsable_user_id")}
                      />
                      {form.formState.errors.responsable_user_id && (
                        <p className="text-xs text-destructive">
                          {t("errors:api.VALIDATION_ERROR")}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-1.5 text-start">
                    <Label htmlFor="sector-description">
                      {t("referentials:sectors.fields.description")}
                    </Label>
                    <Textarea
                      id="sector-description"
                      rows={3}
                      placeholder={t("referentials:sectors.fields.descriptionPlaceholder")}
                      disabled={!canManage}
                      {...form.register("description")}
                    />
                  </div>

                  {canManage && <RequiredFieldsLegend />}

                  <Separator />

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      {panelMode.kind === "edit" && selectedSector && canManage && (
                        <Button
                          type="button"
                          variant={selectedSector.statut === "ACTIF" ? "outline" : "secondary"}
                          onClick={() => setStatusDialogOpen(true)}
                          disabled={updateStatusMutation.isPending}
                          className="gap-1.5"
                        >
                          <Power className="h-4 w-4" />
                          <span>
                            {selectedSector.statut === "ACTIF"
                              ? t("referentials:sectors.actions.deactivate")
                              : t("referentials:sectors.actions.activate")}
                          </span>
                        </Button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCancel}
                        disabled={isSaving}
                      >
                        {t("referentials:sectors.actions.cancel")}
                      </Button>
                      {canManage && (
                        <Button type="submit" disabled={isSaving}>
                          {isSaving
                            ? t("common:actions.saving")
                            : t("referentials:sectors.actions.save")}
                        </Button>
                      )}
                    </div>
                  </div>
                </form>
              </CardContent>
            </>
          )}
        </Card>
      </div>

      {/* Confirmation AlertDialog for Activate / Deactivate */}
      {selectedSector && (
        <AlertDialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {selectedSector.statut === "ACTIF"
                  ? t("referentials:sectors.statusDialog.deactivateTitle")
                  : t("referentials:sectors.statusDialog.activateTitle")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {selectedSector.statut === "ACTIF"
                  ? t("referentials:sectors.statusDialog.deactivateDescription", {
                      code: selectedSector.code
                    })
                  : t("referentials:sectors.statusDialog.activateDescription", {
                      code: selectedSector.code
                    })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  void handleConfirmToggleStatus();
                }}
              >
                {t("referentials:sectors.statusDialog.confirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
