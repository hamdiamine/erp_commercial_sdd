import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  Building,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Map as MapIcon,
  MapPin,
  Plus,
  Search
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Skeleton,
  cn
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../../components/page-states.js";
import {
  SECTOR_ENTITY_TYPES,
  TUNISIAN_GOVERNORATES,
  type SectorEntityType,
  type SectorStatus
} from "./constants.js";
import type { SectorFilters, SectorZoneTreeNodeDto } from "./hooks.js";

interface SectorTreeViewProps {
  nodes: SectorZoneTreeNodeDto[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  filters: SectorFilters;
  onFiltersChange: (next: SectorFilters) => void;
  selectedId: string | null;
  canManage: boolean;
  onSelectNode: (node: SectorZoneTreeNodeDto) => void;
  onCreateRoot: () => void;
  onCreateChild: (parent: SectorZoneTreeNodeDto) => void;
}

function getTypeIcon(type: SectorEntityType) {
  switch (type) {
    case "DIRECTION_CENTRALE":
      return Building;
    case "DIRECTION_REGIONALE":
      return GitBranch;
    case "ZONE":
      return MapIcon;
    case "SECTEUR":
      return MapPin;
  }
}

function getTypeBadgeVariant(
  type: SectorEntityType
): "default" | "secondary" | "outline" | "warning" {
  switch (type) {
    case "DIRECTION_CENTRALE":
      return "default";
    case "DIRECTION_REGIONALE":
      return "warning";
    case "ZONE":
      return "secondary";
    case "SECTEUR":
      return "outline";
  }
}

function collectAllIds(nodes: SectorZoneTreeNodeDto[], acc: Set<string> = new Set()): Set<string> {
  for (const node of nodes) {
    acc.add(node.id);
    if (node.children.length > 0) {
      collectAllIds(node.children, acc);
    }
  }
  return acc;
}

interface TreeNodeRowProps {
  node: SectorZoneTreeNodeDto;
  depth: number;
  expandedIds: ReadonlySet<string>;
  selectedId: string | null;
  canManage: boolean;
  isArabic: boolean;
  onToggle: (id: string) => void;
  onSelect: (node: SectorZoneTreeNodeDto) => void;
  onCreateChild: (parent: SectorZoneTreeNodeDto) => void;
}

function TreeNodeRow({
  node,
  depth,
  expandedIds,
  selectedId,
  canManage,
  isArabic,
  onToggle,
  onSelect,
  onCreateChild
}: TreeNodeRowProps) {
  const { t } = useTranslation(["referentials"]);
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedId === node.id;
  const TypeIcon = getTypeIcon(node.type_entite);
  const displayLabel = isArabic && node.libelle_ar ? node.libelle_ar : node.libelle_fr;

  return (
    <div role="treeitem" aria-expanded={hasChildren ? isExpanded : undefined} aria-selected={isSelected}>
      <div
        className={cn(
          "group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
          isSelected
            ? "bg-primary/10 text-foreground ring-1 ring-primary/30"
            : "hover:bg-muted/70 text-foreground"
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggle(node.id);
              }}
              aria-label={isExpanded ? t("referentials:sectors.collapseAll") : t("referentials:sectors.expandAll")}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground rtl:rotate-180" />
              )}
            </button>
          ) : (
            <span className="h-6 w-6 shrink-0" aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={() => onSelect(node)}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-start focus-visible:outline-none"
          >
            <TypeIcon
              className={cn(
                "h-4 w-4 shrink-0",
                isSelected ? "text-primary" : "text-muted-foreground"
              )}
            />
            <span
              dir="ltr"
              className="shrink-0 font-mono text-xs font-semibold tabular-nums text-foreground"
            >
              {node.code}
            </span>
            <span className="min-w-0 truncate font-medium">{displayLabel}</span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Badge variant={getTypeBadgeVariant(node.type_entite)} className="hidden text-[11px] sm:inline-flex">
            {t(`referentials:sectors.types.${node.type_entite}`)}
          </Badge>
          <Badge
            variant={node.statut === "ACTIF" ? "success" : "secondary"}
            className="text-[11px]"
          >
            {t(`referentials:sectors.status.${node.statut}`)}
          </Badge>

          {canManage && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-primary hover:bg-primary/10 hover:text-primary"
              onClick={(e) => {
                e.stopPropagation();
                onCreateChild(node);
              }}
            >
              <Plus className="me-1 h-3 w-3" />
              <span>{t("referentials:sectors.addChildButton")}</span>
            </Button>
          )}
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div
          role="group"
          className="ms-4 mt-0.5 space-y-0.5 border-s border-border ps-2.5"
        >
          {node.children.map((child) => (
            <TreeNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              selectedId={selectedId}
              canManage={canManage}
              isArabic={isArabic}
              onToggle={onToggle}
              onSelect={onSelect}
              onCreateChild={onCreateChild}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function SectorTreeView({
  nodes,
  isLoading,
  isError,
  onRetry,
  filters,
  onFiltersChange,
  selectedId,
  canManage,
  onSelectNode,
  onCreateRoot,
  onCreateChild
}: SectorTreeViewProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const isArabic = i18n.language === "ar";

  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(() => new Set());
  const initializedRef = React.useRef(false);

  React.useEffect(() => {
    if (nodes.length > 0 && !initializedRef.current) {
      initializedRef.current = true;
      setExpandedIds(collectAllIds(nodes));
    }
  }, [nodes]);

  // Auto-expand all nodes when a filter/search is active so matches are immediately visible
  const hasActiveFilter = Boolean(
    filters.search?.trim() || filters.type_entite || filters.gouvernorat || filters.statut
  );
  React.useEffect(() => {
    if (hasActiveFilter && nodes.length > 0) {
      setExpandedIds(collectAllIds(nodes));
    }
  }, [hasActiveFilter, nodes]);

  const toggleNode = (id: string) => {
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

  const selectClassName =
    "flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <Card className="flex flex-col">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{t("referentials:sectors.treeTitle")}</CardTitle>
          <div className="flex items-center gap-1.5">
            {nodes.length > 0 && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  onClick={() => setExpandedIds(collectAllIds(nodes))}
                >
                  {t("referentials:sectors.expandAll")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs"
                  onClick={() => setExpandedIds(new Set())}
                >
                  {t("referentials:sectors.collapseAll")}
                </Button>
              </>
            )}
            {canManage && (
              <Button type="button" size="sm" onClick={onCreateRoot}>
                <Plus className="me-1.5 h-4 w-4" />
                <span>{t("referentials:sectors.newRootButton")}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Search & Filters */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={filters.search ?? ""}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              placeholder={t("referentials:sectors.searchPlaceholder")}
              className="h-9 ps-8"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select
              aria-label={t("referentials:sectors.fields.typeEntite")}
              value={filters.type_entite ?? ""}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  type_entite: e.target.value as SectorEntityType | ""
                })
              }
              className={selectClassName}
            >
              <option value="">{t("referentials:sectors.allTypes")}</option>
              {SECTOR_ENTITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`referentials:sectors.types.${type}`)}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:sectors.fields.gouvernorat")}
              value={filters.gouvernorat ?? ""}
              onChange={(e) => onFiltersChange({ ...filters, gouvernorat: e.target.value })}
              className={selectClassName}
            >
              <option value="">{t("referentials:sectors.allGovernorates")}</option>
              {TUNISIAN_GOVERNORATES.map((gov) => (
                <option key={gov.value} value={gov.value}>
                  {isArabic ? gov.labelAr : gov.labelFr}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:sectors.fields.statut")}
              value={filters.statut ?? ""}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  statut: e.target.value as SectorStatus | ""
                })
              }
              className={selectClassName}
            >
              <option value="">{t("referentials:sectors.allStatuses")}</option>
              <option value="ACTIF">{t("referentials:sectors.status.ACTIF")}</option>
              <option value="INACTIF">{t("referentials:sectors.status.INACTIF")}</option>
            </select>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-0">
        {isLoading ? (
          <div className="space-y-2 py-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="ms-6 h-9 w-[calc(100%-1.5rem)]" />
            <Skeleton className="ms-12 h-9 w-[calc(100%-3rem)]" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : isError ? (
          <ErrorState onRetry={onRetry} />
        ) : nodes.length === 0 ? (
          <EmptyState
            title={t("referentials:sectors.emptyTitle")}
            description={t("referentials:sectors.emptyDescription")}
            {...(canManage
              ? {
                  action: (
                    <Button type="button" size="sm" onClick={onCreateRoot}>
                      <Plus className="me-1.5 h-4 w-4" />
                      {t("referentials:sectors.newRootButton")}
                    </Button>
                  )
                }
              : {})}
          />
        ) : (
          <div role="tree" aria-label={t("referentials:sectors.treeTitle")} className="space-y-1">
            {nodes.map((root) => (
              <TreeNodeRow
                key={root.id}
                node={root}
                depth={0}
                expandedIds={expandedIds}
                selectedId={selectedId}
                canManage={canManage}
                isArabic={isArabic}
                onToggle={toggleNode}
                onSelect={onSelectNode}
                onCreateChild={onCreateChild}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
