import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  ChevronRight,
  FolderTree,
  Link2,
  Search,
  Unlink
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Checkbox,
  Input,
  Label,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../../components/page-states.js";
import type {
  Vocabulary,
  VocabularyChildItem,
  VocabularyType
} from "../../features/referentials/types.js";
import {
  useAssociateVocabularyChildrenMutation,
  useDissociateVocabularyChildMutation,
  useVocabulariesQuery,
  useVocabularyChildrenQuery
} from "../../features/referentials/vocabularies-hooks.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";

export interface HierarchyBreadcrumbNode {
  id: string;
  code: string;
  libelle_fr: string;
  libelle_ar: string | null;
}

interface VocabularyHierarchySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rootVocabulary: Vocabulary | null;
  vocabularyTypes: VocabularyType[];
  canManage: boolean;
}

export function VocabularyHierarchySheet({
  open,
  onOpenChange,
  rootVocabulary,
  vocabularyTypes,
  canManage
}: VocabularyHierarchySheetProps) {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";

  const [trail, setTrail] = React.useState<HierarchyBreadcrumbNode[]>([]);
  const [filterTypeId, setFilterTypeId] = React.useState<string>("");
  const [candidateSearch, setCandidateSearch] = React.useState<string>("");
  const [selectedChildIds, setSelectedChildIds] = React.useState<Set<string>>(new Set());
  const [inlineErrorKey, setInlineErrorKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && rootVocabulary) {
      setTrail([
        {
          id: rootVocabulary.id,
          code: rootVocabulary.code,
          libelle_fr: rootVocabulary.libelle_fr,
          libelle_ar: rootVocabulary.libelle_ar
        }
      ]);
      setSelectedChildIds(new Set());
      setInlineErrorKey(null);
      setCandidateSearch("");
    }
  }, [open, rootVocabulary]);

  const currentNode = trail[trail.length - 1] ?? null;
  const currentParentId = open && currentNode ? currentNode.id : null;

  const childrenQuery = useVocabularyChildrenQuery(currentParentId);
  const candidatesQuery = useVocabulariesQuery({
    ...(filterTypeId ? { typeId: filterTypeId } : {}),
    ...(candidateSearch.trim().length > 0 ? { search: candidateSearch.trim() } : {}),
    enabled: open && Boolean(currentParentId) && canManage
  });

  const associateMutation = useAssociateVocabularyChildrenMutation();
  const dissociateMutation = useDissociateVocabularyChildMutation();

  const typeMap = React.useMemo(() => {
    const map = new Map<string, VocabularyType>();
    for (const vt of vocabularyTypes) {
      map.set(vt.id, vt);
    }
    return map;
  }, [vocabularyTypes]);

  const associatedChildren = childrenQuery.data ?? [];
  const associatedChildIdSet = React.useMemo(
    () => new Set(associatedChildren.map((c) => c.id)),
    [associatedChildren]
  );

  const availableCandidates = React.useMemo(() => {
    const items = candidatesQuery.data ?? [];
    return items.filter(
      (item) => item.id !== currentParentId && !associatedChildIdSet.has(item.id)
    );
  }, [candidatesQuery.data, currentParentId, associatedChildIdSet]);

  const getLabel = (fr: string, ar: string | null) => (isArabic && ar ? ar : fr);

  const handleDrillDown = (child: VocabularyChildItem) => {
    setTrail((prev) => [
      ...prev,
      {
        id: child.id,
        code: child.code,
        libelle_fr: child.libelle_fr,
        libelle_ar: child.libelle_ar
      }
    ]);
    setSelectedChildIds(new Set());
    setInlineErrorKey(null);
  };

  const handleBreadcrumbClick = (index: number) => {
    setTrail((prev) => prev.slice(0, index + 1));
    setSelectedChildIds(new Set());
    setInlineErrorKey(null);
  };

  const toggleCandidate = (candidateId: string, checked: boolean) => {
    setInlineErrorKey(null);
    setSelectedChildIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(candidateId);
      } else {
        next.delete(candidateId);
      }
      return next;
    });
  };

  const handleAssociateSelected = async () => {
    if (!currentParentId || selectedChildIds.size === 0) return;
    setInlineErrorKey(null);
    try {
      await associateMutation.mutateAsync({
        parentId: currentParentId,
        childIds: Array.from(selectedChildIds)
      });
      setSelectedChildIds(new Set());
      toast.success(t("referentials:vocabularies.toasts.childrenLinked"));
    } catch (error) {
      const key = getApiErrorTranslationKey(error);
      setInlineErrorKey(key);
      toast.error(t(key));
    }
  };

  const handleDissociate = async (childId: string) => {
    if (!currentParentId) return;
    setInlineErrorKey(null);
    try {
      await dissociateMutation.mutateAsync({
        parentId: currentParentId,
        childId
      });
      toast.success(t("referentials:vocabularies.toasts.childUnlinked"));
    } catch (error) {
      const key = getApiErrorTranslationKey(error);
      setInlineErrorKey(key);
      toast.error(t(key));
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="end"
        closeLabel={t("common:actions.close")}
        className="w-full sm:max-w-3xl overflow-y-auto flex flex-col gap-5"
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <FolderTree className="h-5 w-5 text-primary shrink-0" />
            <span>
              {t("referentials:vocabularies.hierarchy.title", {
                code: currentNode?.code ?? ""
              })}
            </span>
          </SheetTitle>
          <SheetDescription>
            {t("referentials:vocabularies.hierarchy.subtitle")}
          </SheetDescription>
        </SheetHeader>

        {/* Recursive Breadcrumb */}
        {trail.length > 0 && (
          <nav
            aria-label={t("referentials:vocabularies.hierarchy.breadcrumbLabel")}
            className="flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-muted/50 px-3 py-2 text-sm"
          >
            {trail.map((node, index) => {
              const isLast = index === trail.length - 1;
              return (
                <React.Fragment key={node.id}>
                  {index > 0 && (
                    <ChevronRight className="h-4 w-4 text-muted-foreground rtl:rotate-180 shrink-0" />
                  )}
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => handleBreadcrumbClick(index)}
                    className={
                      isLast
                        ? "font-semibold text-foreground cursor-default"
                        : "text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
                    }
                  >
                    <span dir="ltr" className="font-mono tabular-nums">
                      {node.code}
                    </span>
                    <span className="ms-1.5 font-normal">
                      ({getLabel(node.libelle_fr, node.libelle_ar)})
                    </span>
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        )}

        {/* Inline business error banner (e.g., ERR-VOC-CYCLE) */}
        {inlineErrorKey && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{t(inlineErrorKey)}</span>
          </div>
        )}

        {/* Associated Children Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("referentials:vocabularies.hierarchy.currentChildrenTitle", {
                count: associatedChildren.length
              })}
            </h3>
          </div>

          {childrenQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : childrenQuery.isError ? (
            <ErrorState
              description={t(getApiErrorTranslationKey(childrenQuery.error))}
              onRetry={() => void childrenQuery.refetch()}
            />
          ) : associatedChildren.length === 0 ? (
            <EmptyState
              title={t("referentials:vocabularies.hierarchy.emptyChildrenTitle")}
              description={t("referentials:vocabularies.hierarchy.emptyChildrenDescription", {
                code: currentNode?.code ?? ""
              })}
            />
          ) : (
            <div className="rounded-md border border-border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">
                      {t("referentials:vocabularies.hierarchy.columns.type")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:vocabularies.hierarchy.columns.code")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:vocabularies.hierarchy.columns.label")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:vocabularies.hierarchy.columns.status")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:vocabularies.hierarchy.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {associatedChildren.map((child) => (
                    <TableRow key={child.id}>
                      <TableCell>
                        <Badge variant="outline">
                          {getLabel(
                            child.type_vocabulaire.libelle_fr,
                            child.type_vocabulaire.libelle_ar
                          )}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span dir="ltr" className="font-mono text-sm font-medium tabular-nums">
                          {child.code}
                        </span>
                      </TableCell>
                      <TableCell className="text-start">
                        {getLabel(child.libelle_fr, child.libelle_ar)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={child.statut === "ACTIF" ? "default" : "secondary"}>
                          {t(`referentials:vocabularies.status.${child.statut}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleDrillDown(child)}
                          >
                            <FolderTree className="h-3.5 w-3.5 me-1.5" />
                            <span>{t("referentials:vocabularies.actions.viewChildren")}</span>
                            <Badge
                              variant="secondary"
                              className="ms-1.5 px-1.5 py-0 text-xs tabular-nums"
                              dir="ltr"
                            >
                              {child.children_count}
                            </Badge>
                            <ChevronRight className="h-3.5 w-3.5 ms-1 rtl:rotate-180" />
                          </Button>
                          {canManage && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              disabled={dissociateMutation.isPending}
                              onClick={() => void handleDissociate(child.id)}
                            >
                              <Unlink className="h-3.5 w-3.5 me-1" />
                              {t("referentials:vocabularies.actions.dissociate")}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {canManage && associatedChildren.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("referentials:vocabularies.hierarchy.dissociateNotice")}
            </p>
          )}
        </section>

        {/* Associate Existing Children Section (No Recreation Form) */}
        {canManage && (
          <>
            <Separator />
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-primary" />
                  <span>{t("referentials:vocabularies.hierarchy.associateSectionTitle")}</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("referentials:vocabularies.hierarchy.associateSectionDescription")}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="hierarchy-filter-type">
                    {t("referentials:vocabularies.hierarchy.filterTypeLabel")}
                  </Label>
                  <select
                    id="hierarchy-filter-type"
                    value={filterTypeId}
                    onChange={(e) => setFilterTypeId(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">
                      {t("referentials:vocabularies.hierarchy.allTypesOption")}
                    </option>
                    {vocabularyTypes.map((vt) => (
                      <option key={vt.id} value={vt.id}>
                        {getLabel(vt.libelle_fr, vt.libelle_ar)} ({vt.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="hierarchy-candidate-search">
                    {t("common:actions.search")}
                  </Label>
                  <div className="relative">
                    <Search className="h-4 w-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <Input
                      id="hierarchy-candidate-search"
                      value={candidateSearch}
                      onChange={(e) => setCandidateSearch(e.target.value)}
                      placeholder={t(
                        "referentials:vocabularies.hierarchy.candidateSearchPlaceholder"
                      )}
                      className="ps-9"
                    />
                  </div>
                </div>
              </div>

              {candidatesQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ) : candidatesQuery.isError ? (
                <ErrorState
                  description={t(getApiErrorTranslationKey(candidatesQuery.error))}
                  onRetry={() => void candidatesQuery.refetch()}
                />
              ) : availableCandidates.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  {t("referentials:vocabularies.hierarchy.noCandidates")}
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto rounded-md border border-border divide-y divide-border">
                  {availableCandidates.map((candidate) => {
                    const checked = selectedChildIds.has(candidate.id);
                    const vt = typeMap.get(candidate.type_vocabulaire_id);
                    return (
                      <label
                        key={candidate.id}
                        className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm cursor-pointer hover:bg-muted/50"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(value) =>
                              toggleCandidate(candidate.id, value === true)
                            }
                          />
                          <span
                            dir="ltr"
                            className="font-mono text-xs font-semibold tabular-nums shrink-0"
                          >
                            {candidate.code}
                          </span>
                          <span className="truncate text-foreground">
                            {getLabel(candidate.libelle_fr, candidate.libelle_ar)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {vt && (
                            <Badge variant="outline" className="text-xs">
                              {getLabel(vt.libelle_fr, vt.libelle_ar)}
                            </Badge>
                          )}
                          {candidate.statut === "INACTIF" && (
                            <Badge variant="secondary" className="text-xs">
                              {t("referentials:vocabularies.status.INACTIF")}
                            </Badge>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-end">
                <Button
                  type="button"
                  disabled={selectedChildIds.size === 0 || associateMutation.isPending}
                  onClick={() => void handleAssociateSelected()}
                >
                  <Link2 className="h-4 w-4 me-2" />
                  {t("referentials:vocabularies.hierarchy.associateButton", {
                    count: selectedChildIds.size
                  })}
                </Button>
              </div>
            </section>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
