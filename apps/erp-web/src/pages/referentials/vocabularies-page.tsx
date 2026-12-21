import * as React from "react";
import { useTranslation } from "react-i18next";
import { FolderTree, Pencil, Plus, Power, Search } from "lucide-react";
import { toast } from "sonner";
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
import { usePermissions } from "../../features/auth/use-permissions.js";
import type { Vocabulary, VocabularyType } from "../../features/referentials/types.js";
import {
  useCreateVocabularyMutation,
  useUpdateVocabularyMutation,
  useUpdateVocabularyStatusMutation,
  useVocabulariesQuery,
  useVocabularyTypesQuery
} from "../../features/referentials/vocabularies-hooks.js";
import { getApiErrorTranslationKey } from "../../lib/api-client.js";
import { VocabularyHierarchySheet } from "./vocabulary-hierarchy-sheet.js";

type ModalMode = "create" | "edit";

export function VocabulariesPage() {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("vocabularies:manage");
  const isArabic = i18n.language === "ar";

  const [selectedTypeId, setSelectedTypeId] = React.useState("");
  const [search, setSearch] = React.useState("");

  // Form dialog state (independent creation/edit without parent field)
  const [modalOpen, setModalOpen] = React.useState(false);
  const [modalMode, setModalMode] = React.useState<ModalMode>("create");
  const [editingItem, setEditingItem] = React.useState<Vocabulary | null>(null);
  const [code, setCode] = React.useState("");
  const [libelleFr, setLibelleFr] = React.useState("");
  const [libelleAr, setLibelleAr] = React.useState("");
  const [ordreAffichage, setOrdreAffichage] = React.useState("0");

  // Status confirmation dialog
  const [statusTarget, setStatusTarget] = React.useState<Vocabulary | null>(null);

  // Dedicated hierarchy sheet
  const [hierarchyRoot, setHierarchyRoot] = React.useState<Vocabulary | null>(null);
  const [hierarchyOpen, setHierarchyOpen] = React.useState(false);

  const typesQuery = useVocabularyTypesQuery();
  const vocabularyTypes = typesQuery.data ?? [];

  React.useEffect(() => {
    if (!selectedTypeId && vocabularyTypes.length > 0) {
      const first = vocabularyTypes[0];
      if (first) {
        setSelectedTypeId(first.id);
      }
    }
  }, [selectedTypeId, vocabularyTypes]);

  const selectedType: VocabularyType | null =
    vocabularyTypes.find((vt) => vt.id === selectedTypeId) ?? null;

  const vocabulariesQuery = useVocabulariesQuery({
    typeId: selectedTypeId,
    ...(search.trim().length > 0 ? { search: search.trim() } : {})
  });

  const createMutation = useCreateVocabularyMutation();
  const updateMutation = useUpdateVocabularyMutation();
  const statusMutation = useUpdateVocabularyStatusMutation();

  const vocabularies = vocabulariesQuery.data ?? [];

  const getTypeLabel = (vt: VocabularyType) => (isArabic && vt.libelle_ar ? vt.libelle_ar : vt.libelle_fr);
  const getVocabLabel = (v: Vocabulary) => (isArabic && v.libelle_ar ? v.libelle_ar : v.libelle_fr);

  const openCreateModal = () => {
    setModalMode("create");
    setEditingItem(null);
    setCode("");
    setLibelleFr("");
    setLibelleAr("");
    setOrdreAffichage("0");
    setModalOpen(true);
  };

  const openEditModal = (item: Vocabulary) => {
    setModalMode("edit");
    setEditingItem(item);
    setCode(item.code);
    setLibelleFr(item.libelle_fr);
    setLibelleAr(item.libelle_ar ?? "");
    setOrdreAffichage(String(item.ordre_affichage));
    setModalOpen(true);
  };

  const openHierarchySheet = (item: Vocabulary) => {
    setHierarchyRoot(item);
    setHierarchyOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTypeId) return;

    const parsedOrder = Number.parseInt(ordreAffichage, 10);
    const safeOrder = Number.isNaN(parsedOrder) || parsedOrder < 0 ? 0 : parsedOrder;

    try {
      if (modalMode === "create") {
        await createMutation.mutateAsync({
          type_vocabulaire_id: selectedTypeId,
          code: code.trim(),
          libelle_fr: libelleFr.trim(),
          libelle_ar: libelleAr.trim() || null,
          ordre_affichage: safeOrder
        });
        toast.success(t("referentials:vocabularies.toasts.created"));
      } else if (editingItem) {
        await updateMutation.mutateAsync({
          id: editingItem.id,
          code: code.trim(),
          libelle_fr: libelleFr.trim(),
          libelle_ar: libelleAr.trim() || null,
          ordre_affichage: safeOrder,
          version_lock: editingItem.version_lock
        });
        toast.success(t("referentials:vocabularies.toasts.updated"));
      }
      setModalOpen(false);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.statut === "ACTIF" ? "INACTIF" : "ACTIF";
    try {
      await statusMutation.mutateAsync({
        id: statusTarget.id,
        statut: nextStatus,
        version_lock: statusTarget.version_lock
      });
      toast.success(t("referentials:vocabularies.toasts.statusUpdated"));
      setStatusTarget(null);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {t("referentials:vocabularies.title")}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("referentials:vocabularies.subtitle")}
          </p>
        </div>

        {canManage && selectedTypeId && (
          <Button type="button" onClick={openCreateModal}>
            <Plus className="h-4 w-4 me-2" />
            {t("referentials:vocabularies.newRootButton")}
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="vocabulary-type-select">
                {t("referentials:vocabularies.typeSelectorLabel")}
              </Label>
              {typesQuery.isLoading ? (
                <Skeleton className="h-10 w-full" />
              ) : (
                <select
                  id="vocabulary-type-select"
                  value={selectedTypeId}
                  onChange={(e) => {
                    setSelectedTypeId(e.target.value);
                    setSearch("");
                  }}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">
                    {t("referentials:vocabularies.typeSelectorPlaceholder")}
                  </option>
                  {vocabularyTypes.map((vt) => (
                    <option key={vt.id} value={vt.id}>
                      {getTypeLabel(vt)} ({vt.code})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vocabulary-search">{t("common:actions.search")}</Label>
              <div className="relative">
                <Search className="h-4 w-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <Input
                  id="vocabulary-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("referentials:vocabularies.searchPlaceholder")}
                  className="ps-9"
                  disabled={!selectedTypeId}
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {typesQuery.isError ? (
            <ErrorState
              description={t(getApiErrorTranslationKey(typesQuery.error))}
              onRetry={() => void typesQuery.refetch()}
            />
          ) : !selectedTypeId ? (
            <EmptyState
              title={t("referentials:vocabularies.selectTypeTitle")}
              description={t("referentials:vocabularies.selectTypeDescription")}
            />
          ) : vocabulariesQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : vocabulariesQuery.isError ? (
            <ErrorState
              description={t(getApiErrorTranslationKey(vocabulariesQuery.error))}
              onRetry={() => void vocabulariesQuery.refetch()}
            />
          ) : vocabularies.length === 0 ? (
            <EmptyState
              title={t("referentials:vocabularies.emptyTitle")}
              description={t("referentials:vocabularies.emptyDescription")}
            />
          ) : (
            <div className="rounded-md border border-border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">
                      {t("referentials:vocabularies.columns.code")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:vocabularies.columns.label")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:vocabularies.columns.children")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:vocabularies.columns.order")}
                    </TableHead>
                    <TableHead className="text-start">
                      {t("referentials:vocabularies.columns.status")}
                    </TableHead>
                    <TableHead className="text-end">
                      {t("referentials:vocabularies.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vocabularies.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <span dir="ltr" className="font-mono text-sm font-medium tabular-nums">
                          {item.code}
                        </span>
                      </TableCell>
                      <TableCell className="text-start font-medium">
                        {getVocabLabel(item)}
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openHierarchySheet(item)}
                        >
                          <FolderTree className="h-3.5 w-3.5 me-1.5" />
                          <span>{t("referentials:vocabularies.actions.manageHierarchy")}</span>
                          <Badge
                            variant="secondary"
                            className="ms-1.5 px-1.5 py-0 text-xs tabular-nums"
                            dir="ltr"
                          >
                            {item.children_count}
                          </Badge>
                        </Button>
                      </TableCell>
                      <TableCell className="text-end">
                        <span dir="ltr" className="tabular-nums text-muted-foreground">
                          {item.ordre_affichage}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={item.statut === "ACTIF" ? "default" : "secondary"}>
                          {t(`referentials:vocabularies.status.${item.statut}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        {canManage && (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditModal(item)}
                            >
                              <Pencil className="h-3.5 w-3.5 me-1" />
                              {t("referentials:vocabularies.actions.edit")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setStatusTarget(item)}
                            >
                              <Power className="h-3.5 w-3.5 me-1" />
                              {item.statut === "ACTIF"
                                ? t("referentials:vocabularies.actions.deactivate")
                                : t("referentials:vocabularies.actions.activate")}
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Dialog (no parent field) */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {modalMode === "create"
                ? t("referentials:vocabularies.createRootTitle")
                : t("referentials:vocabularies.editTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("referentials:vocabularies.dialogDescription")}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {selectedType && (
              <div className="space-y-1.5">
                <Label>{t("referentials:vocabularies.fields.type")}</Label>
                <Input value={`${getTypeLabel(selectedType)} (${selectedType.code})`} disabled />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="vocab-code" required>
                {t("referentials:vocabularies.fields.code")}
              </Label>
              <Input
                id="vocab-code"
                dir="ltr"
                className="font-mono tabular-nums"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t("referentials:vocabularies.fields.codePlaceholder")}
                aria-required="true"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vocab-libelle-fr" required>
                {t("referentials:vocabularies.fields.libelleFr")}
              </Label>
              <Input
                id="vocab-libelle-fr"
                value={libelleFr}
                onChange={(e) => setLibelleFr(e.target.value)}
                aria-required="true"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vocab-libelle-ar">
                {t("referentials:vocabularies.fields.libelleAr")}
              </Label>
              <Input
                id="vocab-libelle-ar"
                dir="rtl"
                value={libelleAr}
                onChange={(e) => setLibelleAr(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vocab-order">
                {t("referentials:vocabularies.fields.ordreAffichage")}
              </Label>
              <Input
                id="vocab-order"
                type="number"
                min={0}
                dir="ltr"
                className="tabular-nums"
                value={ordreAffichage}
                onChange={(e) => setOrdreAffichage(e.target.value)}
              />
            </div>

            <RequiredFieldsLegend />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" disabled={isSaving}>
                {t("common:actions.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Status Confirmation Dialog */}
      <AlertDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:vocabularies.statusDialog.deactivateTitle")
                : t("referentials:vocabularies.statusDialog.activateTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.statut === "ACTIF"
                ? t("referentials:vocabularies.statusDialog.deactivateDescription", {
                    code: statusTarget.code
                  })
                : t("referentials:vocabularies.statusDialog.activateDescription", {
                    code: statusTarget?.code ?? ""
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleConfirmStatusChange()}
              disabled={statusMutation.isPending}
            >
              {t("referentials:vocabularies.statusDialog.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dedicated Hierarchy Panel */}
      <VocabularyHierarchySheet
        open={hierarchyOpen}
        onOpenChange={setHierarchyOpen}
        rootVocabulary={hierarchyRoot}
        vocabularyTypes={vocabularyTypes}
        canManage={canManage}
      />
    </div>
  );
}
