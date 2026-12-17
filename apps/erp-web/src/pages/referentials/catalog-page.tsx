import * as React from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Card, CardContent } from "@repo/ui";
import { EmptyState } from "../../components/page-states.js";
import { usePermissions } from "../../features/auth/use-permissions.js";
import {
  useCatalogItemsListQuery,
  useCatalogTreeQuery,
  useCreateFamilyMutation,
  useCreateItemMutation,
  useCreateSubFamilyMutation,
  useUpdateFamilyMutation,
  useUpdateFamilyStatusMutation,
  useUpdateItemMutation,
  useUpdateItemStatusMutation,
  useUpdateSubFamilyMutation,
  useUpdateSubFamilyStatusMutation,
  useVocabulariesByTypeCodeQuery
} from "../../features/referentials/catalog-hooks.js";
import { useVatRatesQuery } from "../../features/referentials/vat-hooks.js";
import { ArticleDetailsForm } from "../../features/referentials/catalog/ArticleDetailsForm.js";
import {
  CatalogTreePanel,
  type CatalogSelectedNode
} from "../../features/referentials/catalog/CatalogTreePanel.js";
import { FamilyDetailsForm } from "../../features/referentials/catalog/FamilyDetailsForm.js";
import { SubFamilyDetailsForm } from "../../features/referentials/catalog/SubFamilyDetailsForm.js";
import type {
  ActiveStatus,
  ArticleFamily,
  ArticleService,
  ArticleStatus,
  ArticleSubFamily,
  CatalogFamilyTreeNode,
  CatalogSubFamilyTreeNode,
  CreateArticleFamilyInput,
  CreateArticleServiceInput,
  CreateArticleSubFamilyInput,
  UpdateArticleFamilyInput,
  UpdateArticleServiceInput,
  UpdateArticleSubFamilyInput
} from "../../features/referentials/types.js";
import { ApiError } from "../../lib/api-client.js";

type CatalogPanelState =
  | { kind: "idle" }
  | { kind: "createFamily" }
  | { kind: "editFamily"; id: string; snapshot: ArticleFamily }
  | {
      kind: "createSubFamily";
      family: ArticleFamily;
      parentSubFamily: ArticleSubFamily | null;
    }
  | { kind: "editSubFamily"; id: string; snapshot: ArticleSubFamily }
  | { kind: "createArticle"; family: ArticleFamily; subFamily: ArticleSubFamily }
  | { kind: "editArticle"; id: string; snapshot: ArticleService };

function flattenCatalogTree(tree: readonly CatalogFamilyTreeNode[]): {
  families: ArticleFamily[];
  subFamilies: ArticleSubFamily[];
  articles: ArticleService[];
} {
  const families: ArticleFamily[] = [];
  const subFamilies: ArticleSubFamily[] = [];
  const articles: ArticleService[] = [];

  const walkSubs = (subs: readonly CatalogSubFamilyTreeNode[]) => {
    for (const sf of subs) {
      subFamilies.push(sf);
      for (const item of sf.items) {
        articles.push(item);
      }
      if (sf.children.length > 0) {
        walkSubs(sf.children);
      }
    }
  };

  for (const fam of tree) {
    families.push(fam);
    walkSubs(fam.sub_families);
  }

  return { families, subFamilies, articles };
}

export function CatalogPage() {
  const { t } = useTranslation(["referentials", "errors", "common"]);
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("products:manage");

  const [search, setSearch] = React.useState("");
  const [natureIdFilter, setNatureIdFilter] = React.useState("");
  const [statutFilter, setStatutFilter] = React.useState<ArticleStatus | "">("");
  const [panel, setPanel] = React.useState<CatalogPanelState>({ kind: "idle" });
  const [apiError, setApiError] = React.useState<string | null>(null);

  const filteredTreeQuery = useCatalogTreeQuery({
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(natureIdFilter ? { nature_id: natureIdFilter } : {}),
    ...(statutFilter ? { statut: statutFilter } : {})
  });

  const fullTreeQuery = useCatalogTreeQuery({});
  const familyNaturesQuery = useVocabulariesByTypeCodeQuery("NATURE_FAMILLE");
  const articleTypesQuery = useVocabulariesByTypeCodeQuery("TYPE_ARTICLE");
  const unitsQuery = useVocabulariesByTypeCodeQuery("UNITE_MESURE");
  const entityTypesQuery = useVocabulariesByTypeCodeQuery("TYPE_ENTITE");
  const vatRatesQuery = useVatRatesQuery({});
  const activeItemsQuery = useCatalogItemsListQuery("ACTIF");

  const createFamilyMut = useCreateFamilyMutation();
  const updateFamilyMut = useUpdateFamilyMutation();
  const updateFamilyStatusMut = useUpdateFamilyStatusMutation();

  const createSubFamilyMut = useCreateSubFamilyMutation();
  const updateSubFamilyMut = useUpdateSubFamilyMutation();
  const updateSubFamilyStatusMut = useUpdateSubFamilyStatusMutation();

  const createItemMut = useCreateItemMutation();
  const updateItemMut = useUpdateItemMutation();
  const updateItemStatusMut = useUpdateItemStatusMutation();

  const fullCatalog = React.useMemo(
    () => flattenCatalogTree(fullTreeQuery.data ?? []),
    [fullTreeQuery.data]
  );

  const resolveApiErrorMessage = React.useCallback(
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

  const selectedNode: CatalogSelectedNode = React.useMemo(() => {
    if (panel.kind === "editFamily") return { kind: "family", id: panel.id };
    if (panel.kind === "editSubFamily") return { kind: "subFamily", id: panel.id };
    if (panel.kind === "editArticle") return { kind: "article", id: panel.id };
    return null;
  }, [panel]);

  const activeFamily =
    panel.kind === "editFamily"
      ? (fullCatalog.families.find((f) => f.id === panel.id) ?? panel.snapshot)
      : undefined;

  const activeSubFamily =
    panel.kind === "editSubFamily"
      ? (fullCatalog.subFamilies.find((sf) => sf.id === panel.id) ?? panel.snapshot)
      : undefined;

  const activeArticle =
    panel.kind === "editArticle"
      ? (fullCatalog.articles.find((a) => a.id === panel.id) ?? panel.snapshot)
      : undefined;

  const isSubmitting =
    createFamilyMut.isPending ||
    updateFamilyMut.isPending ||
    updateFamilyStatusMut.isPending ||
    createSubFamilyMut.isPending ||
    updateSubFamilyMut.isPending ||
    updateSubFamilyStatusMut.isPending ||
    createItemMut.isPending ||
    updateItemMut.isPending ||
    updateItemStatusMut.isPending;

  const handleCreateFamily = async (input: CreateArticleFamilyInput) => {
    setApiError(null);
    try {
      const created = await createFamilyMut.mutateAsync(input);
      toast.success(t("referentials:catalog.toasts.familyCreated"));
      setPanel({ kind: "editFamily", id: created.id, snapshot: created });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleUpdateFamily = async (input: UpdateArticleFamilyInput) => {
    setApiError(null);
    try {
      const updated = await updateFamilyMut.mutateAsync(input);
      toast.success(t("referentials:catalog.toasts.familyUpdated"));
      setPanel({ kind: "editFamily", id: updated.id, snapshot: updated });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleToggleFamilyStatus = async (
    id: string,
    statut: ActiveStatus,
    versionLock: number
  ) => {
    setApiError(null);
    try {
      const updated = await updateFamilyStatusMut.mutateAsync({
        id,
        statut,
        version_lock: versionLock
      });
      toast.success(t("referentials:catalog.toasts.familyStatusUpdated"));
      setPanel({ kind: "editFamily", id: updated.id, snapshot: updated });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleCreateSubFamily = async (input: CreateArticleSubFamilyInput) => {
    setApiError(null);
    try {
      const created = await createSubFamilyMut.mutateAsync(input);
      toast.success(t("referentials:catalog.toasts.subFamilyCreated"));
      setPanel({ kind: "editSubFamily", id: created.id, snapshot: created });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleUpdateSubFamily = async (input: UpdateArticleSubFamilyInput) => {
    setApiError(null);
    try {
      const updated = await updateSubFamilyMut.mutateAsync(input);
      toast.success(t("referentials:catalog.toasts.subFamilyUpdated"));
      setPanel({ kind: "editSubFamily", id: updated.id, snapshot: updated });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleToggleSubFamilyStatus = async (
    id: string,
    statut: ActiveStatus,
    versionLock: number
  ) => {
    setApiError(null);
    try {
      const updated = await updateSubFamilyStatusMut.mutateAsync({
        id,
        statut,
        version_lock: versionLock
      });
      toast.success(t("referentials:catalog.toasts.subFamilyStatusUpdated"));
      setPanel({ kind: "editSubFamily", id: updated.id, snapshot: updated });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleCreateArticle = async (input: CreateArticleServiceInput) => {
    setApiError(null);
    try {
      const created = await createItemMut.mutateAsync(input);
      toast.success(t("referentials:catalog.toasts.articleCreated"));
      setPanel({ kind: "editArticle", id: created.id, snapshot: created });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleUpdateArticle = async (input: UpdateArticleServiceInput) => {
    setApiError(null);
    try {
      const updated = await updateItemMut.mutateAsync(input);
      toast.success(t("referentials:catalog.toasts.articleUpdated"));
      setPanel({ kind: "editArticle", id: updated.id, snapshot: updated });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleChangeArticleStatus = async (
    id: string,
    statut: ArticleStatus,
    versionLock: number
  ) => {
    setApiError(null);
    try {
      const updated = await updateItemStatusMut.mutateAsync({
        id,
        statut,
        version_lock: versionLock
      });
      toast.success(t("referentials:catalog.toasts.articleStatusUpdated"));
      setPanel({ kind: "editArticle", id: updated.id, snapshot: updated });
    } catch (err) {
      setApiError(resolveApiErrorMessage(err));
    }
  };

  const handleCancel = () => {
    setApiError(null);
    setPanel({ kind: "idle" });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 text-start">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {t("referentials:catalog.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("referentials:catalog.subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Start pane: TreeView */}
        <div className="lg:col-span-5">
          <CatalogTreePanel
            tree={filteredTreeQuery.data ?? []}
            familyNatures={familyNaturesQuery.data ?? []}
            isLoading={filteredTreeQuery.isLoading}
            isError={filteredTreeQuery.isError}
            onRetry={() => {
              void filteredTreeQuery.refetch();
            }}
            search={search}
            onSearchChange={setSearch}
            natureIdFilter={natureIdFilter}
            onNatureIdFilterChange={setNatureIdFilter}
            statutFilter={statutFilter}
            onStatutFilterChange={setStatutFilter}
            selectedNode={selectedNode}
            canManage={canManage}
            onSelectFamily={(fam) => {
              setApiError(null);
              setPanel({ kind: "editFamily", id: fam.id, snapshot: fam });
            }}
            onSelectSubFamily={(sf) => {
              setApiError(null);
              setPanel({ kind: "editSubFamily", id: sf.id, snapshot: sf });
            }}
            onSelectArticle={(art) => {
              setApiError(null);
              setPanel({ kind: "editArticle", id: art.id, snapshot: art });
            }}
            onCreateFamily={() => {
              setApiError(null);
              setPanel({ kind: "createFamily" });
            }}
            onCreateSubFamily={(family, parentSubFamily) => {
              setApiError(null);
              setPanel({ kind: "createSubFamily", family, parentSubFamily });
            }}
            onCreateArticle={(family, subFamily) => {
              setApiError(null);
              setPanel({ kind: "createArticle", family, subFamily });
            }}
          />
        </div>

        {/* End pane: 3 strictly separated detail panels */}
        <div className="lg:col-span-7">
          {panel.kind === "idle" && (
            <Card>
              <CardContent className="py-12">
                <EmptyState
                  title={t("referentials:catalog.selectPromptTitle")}
                  description={t("referentials:catalog.selectPromptDescription")}
                />
              </CardContent>
            </Card>
          )}

          {(panel.kind === "createFamily" || panel.kind === "editFamily") && (
            <FamilyDetailsForm
              mode={panel.kind === "createFamily" ? "create" : "edit"}
              {...(activeFamily ? { family: activeFamily } : {})}
              familyNatures={familyNaturesQuery.data ?? []}
              vatRates={vatRatesQuery.data ?? []}
              canManage={canManage}
              isSubmitting={isSubmitting}
              apiError={apiError}
              onCreate={handleCreateFamily}
              onUpdate={handleUpdateFamily}
              onToggleStatus={handleToggleFamilyStatus}
              onCancel={handleCancel}
            />
          )}

          {(panel.kind === "createSubFamily" || panel.kind === "editSubFamily") && (
            <SubFamilyDetailsForm
              mode={panel.kind === "createSubFamily" ? "create" : "edit"}
              {...(activeSubFamily ? { subFamily: activeSubFamily } : {})}
              {...(panel.kind === "createSubFamily"
                ? {
                    defaultFamilyId: panel.family.id,
                    defaultParentSubFamily: panel.parentSubFamily
                  }
                : {})}
              families={fullCatalog.families}
              allSubFamilies={fullCatalog.subFamilies}
              canManage={canManage}
              isSubmitting={isSubmitting}
              apiError={apiError}
              onCreate={handleCreateSubFamily}
              onUpdate={handleUpdateSubFamily}
              onToggleStatus={handleToggleSubFamilyStatus}
              onCancel={handleCancel}
            />
          )}

          {(panel.kind === "createArticle" || panel.kind === "editArticle") && (
            <ArticleDetailsForm
              mode={panel.kind === "createArticle" ? "create" : "edit"}
              {...(activeArticle ? { article: activeArticle } : {})}
              {...(panel.kind === "createArticle"
                ? {
                    defaultFamily: panel.family,
                    defaultSubFamily: panel.subFamily
                  }
                : {})}
              families={fullCatalog.families}
              allSubFamilies={fullCatalog.subFamilies}
              articleTypes={articleTypesQuery.data ?? []}
              units={unitsQuery.data ?? []}
              entityTypes={entityTypesQuery.data ?? []}
              activeArticles={activeItemsQuery.data ?? []}
              canManage={canManage}
              isSubmitting={isSubmitting}
              apiError={apiError}
              onCreate={handleCreateArticle}
              onUpdate={handleUpdateArticle}
              onChangeStatus={handleChangeArticleStatus}
              onCancel={handleCancel}
            />
          )}
        </div>
      </div>
    </div>
  );
}
