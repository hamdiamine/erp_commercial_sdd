import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  Layers,
  Package,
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
import { Can } from "../../auth/can.js";
import type {
  ArticleFamily,
  ArticleService,
  ArticleStatus,
  ArticleSubFamily,
  CatalogFamilyTreeNode,
  CatalogSubFamilyTreeNode,
  Vocabulary
} from "../types.js";

export type CatalogSelectedNode =
  | { kind: "family"; id: string }
  | { kind: "subFamily"; id: string }
  | { kind: "article"; id: string }
  | null;

interface CatalogTreePanelProps {
  tree: readonly CatalogFamilyTreeNode[];
  familyNatures: readonly Vocabulary[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  search: string;
  onSearchChange: (val: string) => void;
  natureIdFilter: string;
  onNatureIdFilterChange: (val: string) => void;
  statutFilter: ArticleStatus | "";
  onStatutFilterChange: (val: ArticleStatus | "") => void;
  selectedNode: CatalogSelectedNode;
  canManage: boolean;
  onSelectFamily: (family: ArticleFamily) => void;
  onSelectSubFamily: (subFamily: ArticleSubFamily) => void;
  onSelectArticle: (article: ArticleService) => void;
  onCreateFamily: () => void;
  onCreateSubFamily: (family: ArticleFamily, parentSubFamily: ArticleSubFamily | null) => void;
  onCreateArticle: (family: ArticleFamily, subFamily: ArticleSubFamily) => void;
}

const STATUSES: readonly ArticleStatus[] = ["ACTIF", "INACTIF", "OBSOLETE"];

function collectExpandableKeys(tree: readonly CatalogFamilyTreeNode[]): string[] {
  const keys: string[] = [];
  const walkSub = (subs: readonly CatalogSubFamilyTreeNode[]) => {
    for (const sf of subs) {
      keys.push(`sf:${sf.id}`);
      if (sf.children.length > 0) {
        walkSub(sf.children);
      }
    }
  };
  for (const fam of tree) {
    keys.push(`fam:${fam.id}`);
    walkSub(fam.sub_families);
  }
  return keys;
}

export function CatalogTreePanel({
  tree,
  familyNatures,
  isLoading,
  isError,
  onRetry,
  search,
  onSearchChange,
  natureIdFilter,
  onNatureIdFilterChange,
  statutFilter,
  onStatutFilterChange,
  selectedNode,
  canManage,
  onSelectFamily,
  onSelectSubFamily,
  onSelectArticle,
  onCreateFamily,
  onCreateSubFamily,
  onCreateArticle
}: CatalogTreePanelProps) {
  const { t, i18n } = useTranslation(["referentials", "common"]);
  const isArabic = i18n.language === "ar";

  const [expanded, setExpanded] = React.useState<Set<string>>(() => new Set());
  const hasAutoExpanded = React.useRef(false);

  React.useEffect(() => {
    if (tree.length > 0 && !hasAutoExpanded.current) {
      hasAutoExpanded.current = true;
      setExpanded(new Set(collectExpandableKeys(tree)));
    }
  }, [tree]);

  React.useEffect(() => {
    if (search.trim() || natureIdFilter || statutFilter) {
      setExpanded(new Set(collectExpandableKeys(tree)));
    }
  }, [tree, search, natureIdFilter, statutFilter]);

  const toggleExpand = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleExpandAll = () => setExpanded(new Set(collectExpandableKeys(tree)));
  const handleCollapseAll = () => setExpanded(new Set());

  const renderSubFamily = (
    family: CatalogFamilyTreeNode,
    sf: CatalogSubFamilyTreeNode,
    depth: number
  ) => {
    const key = `sf:${sf.id}`;
    const isExpanded = expanded.has(key);
    const hasKids = sf.children.length > 0 || sf.items.length > 0;
    const isSelected = selectedNode?.kind === "subFamily" && selectedNode.id === sf.id;
    const label = isArabic && sf.libelle_ar ? sf.libelle_ar : sf.libelle_fr;

    return (
      <div key={sf.id} className="space-y-0.5">
        <div
          style={{ paddingInlineStart: `${String(depth * 14)}px` }}
          className={cn(
            "group flex items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-sm transition-colors",
            isSelected
              ? "bg-primary/10 text-primary"
              : "hover:bg-muted/70 text-foreground"
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleExpand(key)}
              disabled={!hasKids}
              aria-label={
                isExpanded
                  ? t("referentials:catalog.collapseAll")
                  : t("referentials:catalog.expandAll")
              }
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted",
                !hasKids && "invisible"
              )}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectSubFamily(sf)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-start"
            >
              <Folder className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px] font-medium">
                {t("referentials:catalog.nodeBadges.subFamily")}
              </Badge>
              <span dir="ltr" className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                {sf.code}
              </span>
              <span className="truncate text-xs sm:text-sm">{label}</span>
              {sf.statut !== "ACTIF" && (
                <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px]">
                  {t(`referentials:catalog.status.${sf.statut}`)}
                </Badge>
              )}
            </button>
          </div>

          {canManage && (
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-[11px]"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateSubFamily(family, sf);
                }}
              >
                {t("referentials:catalog.addSubFamilyButton")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-[11px]"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateArticle(family, sf);
                }}
              >
                {t("referentials:catalog.addArticleButton")}
              </Button>
            </div>
          )}
        </div>

        {isExpanded && hasKids && (
          <div className="space-y-0.5">
            {sf.children.map((child) => renderSubFamily(family, child, depth + 1))}
            {sf.items.map((article) => {
              const isArtSelected =
                selectedNode?.kind === "article" && selectedNode.id === article.id;
              const artLabel =
                isArabic && article.designation_ar ? article.designation_ar : article.designation_fr;
              const typeLabel =
                isArabic && article.type_article.libelle_ar
                  ? article.type_article.libelle_ar
                  : article.type_article.libelle_fr;

              return (
                <div
                  key={article.id}
                  style={{ paddingInlineStart: `${String((depth + 1) * 14 + 20)}px` }}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                    isArtSelected
                      ? "bg-primary/10 text-primary"
                      : "hover:bg-muted/70 text-foreground"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectArticle(article)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-start"
                  >
                    <Package className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px]">
                      {t("referentials:catalog.nodeBadges.article")}
                    </Badge>
                    <span dir="ltr" className="shrink-0 font-mono text-xs font-semibold tabular-nums">
                      {article.code}
                    </span>
                    <span className="truncate text-xs sm:text-sm">{artLabel}</span>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="hidden text-[11px] text-muted-foreground sm:inline">
                      {typeLabel}
                    </span>
                    {article.statut !== "ACTIF" && (
                      <Badge
                        variant={article.statut === "OBSOLETE" ? "danger" : "secondary"}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {t(`referentials:catalog.status.${article.statut}`)}
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{t("referentials:catalog.treeTitle")}</CardTitle>
          <Can permission="products:manage">
            <Button type="button" size="sm" onClick={onCreateFamily} className="gap-1.5">
              <Plus className="h-4 w-4" />
              <span>{t("referentials:catalog.newFamilyButton")}</span>
            </Button>
          </Can>
        </div>

        {/* Filters bar */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t("referentials:catalog.searchPlaceholder")}
              className="ps-9"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              aria-label={t("referentials:catalog.fields.nature")}
              value={natureIdFilter}
              onChange={(e) => onNatureIdFilterChange(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:catalog.allNatures")}</option>
              {familyNatures.map((n) => (
                <option key={n.id} value={n.id}>
                  {isArabic && n.libelle_ar ? n.libelle_ar : n.libelle_fr}
                </option>
              ))}
            </select>

            <select
              aria-label={t("referentials:catalog.fields.statut")}
              value={statutFilter}
              onChange={(e) => onStatutFilterChange(e.target.value as ArticleStatus | "")}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">{t("referentials:catalog.allStatuses")}</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {t(`referentials:catalog.status.${st}`)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={handleExpandAll}
            >
              {t("referentials:catalog.expandAll")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={handleCollapseAll}
            >
              {t("referentials:catalog.collapseAll")}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto pt-0">
        {isLoading ? (
          <div className="space-y-2 py-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="ms-4 h-8 w-11/12" />
            <Skeleton className="ms-8 h-8 w-10/12" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : isError ? (
          <ErrorState onRetry={onRetry} />
        ) : tree.length === 0 ? (
          <EmptyState
            title={t("referentials:catalog.emptyTitle")}
            description={t("referentials:catalog.emptyDescription")}
          />
        ) : (
          <div className="space-y-1">
            {tree.map((family) => {
              const key = `fam:${family.id}`;
              const isExpanded = expanded.has(key);
              const hasKids = family.sub_families.length > 0;
              const isSelected =
                selectedNode?.kind === "family" && selectedNode.id === family.id;
              const famLabel =
                isArabic && family.libelle_ar ? family.libelle_ar : family.libelle_fr;

              return (
                <div key={family.id} className="space-y-0.5">
                  <div
                    className={cn(
                      "flex items-center justify-between gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium transition-colors",
                      isSelected
                        ? "bg-primary/10 text-primary"
                        : "hover:bg-muted/70 text-foreground"
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleExpand(key)}
                        disabled={!hasKids}
                        aria-label={
                          isExpanded
                            ? t("referentials:catalog.collapseAll")
                            : t("referentials:catalog.expandAll")
                        }
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted",
                          !hasKids && "invisible"
                        )}
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectFamily(family)}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-start"
                      >
                        <Layers className="h-4 w-4 shrink-0 text-primary" />
                        <Badge variant="default" className="shrink-0 px-1.5 py-0 text-[10px]">
                          {t("referentials:catalog.nodeBadges.family")}
                        </Badge>
                        <span
                          dir="ltr"
                          className="shrink-0 font-mono text-xs font-semibold tabular-nums"
                        >
                          {family.code}
                        </span>
                        <span className="truncate">{famLabel}</span>
                        {family.statut !== "ACTIF" && (
                          <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px]">
                            {t(`referentials:catalog.status.${family.statut}`)}
                          </Badge>
                        )}
                      </button>
                    </div>

                    {canManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 shrink-0 px-1.5 text-[11px]"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCreateSubFamily(family, null);
                        }}
                      >
                        {t("referentials:catalog.addSubFamilyButton")}
                      </Button>
                    )}
                  </div>

                  {isExpanded && hasKids && (
                    <div className="space-y-0.5">
                      {family.sub_families.map((sf) => renderSubFamily(family, sf, 1))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
