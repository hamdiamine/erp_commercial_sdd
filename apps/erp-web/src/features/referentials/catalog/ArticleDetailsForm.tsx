import * as React from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { Archive, Power } from "lucide-react";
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
  Checkbox,
  Input,
  Label,
  Separator,
  Switch
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import type {
  ArticleFamily,
  ArticleService,
  ArticleStatus,
  ArticleSubFamily,
  CreateArticleServiceInput,
  UpdateArticleServiceInput,
  Vocabulary
} from "../types.js";

const articleFormSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,30}$/),
  type_article_id: z.string().uuid(),
  designation_fr: z.string().trim().min(2).max(200),
  designation_ar: z.string().trim().max(200).optional(),
  famille_id: z.string().uuid(),
  sous_famille_id: z.string().uuid(),
  unite_id: z.string().uuid(),
  type_entite_indexation_id: z.string().optional(),
  soumis_fodec: z.boolean(),
  prix_verrouille_facture: z.boolean(),
  elements_lies_ids: z.array(z.string().uuid())
});

type ArticleFormValues = z.infer<typeof articleFormSchema>;

interface ArticleDetailsFormProps {
  mode: "create" | "edit";
  article?: ArticleService;
  defaultFamily?: ArticleFamily;
  defaultSubFamily?: ArticleSubFamily;
  families: readonly ArticleFamily[];
  allSubFamilies: readonly ArticleSubFamily[];
  articleTypes: readonly Vocabulary[];
  units: readonly Vocabulary[];
  entityTypes: readonly Vocabulary[];
  activeArticles: readonly ArticleService[];
  canManage: boolean;
  isSubmitting: boolean;
  apiError: string | null;
  onCreate: (input: CreateArticleServiceInput) => Promise<void>;
  onUpdate: (input: UpdateArticleServiceInput) => Promise<void>;
  onChangeStatus: (id: string, nextStatus: ArticleStatus, versionLock: number) => Promise<void>;
  onCancel: () => void;
}

export function ArticleDetailsForm({
  mode,
  article,
  defaultFamily,
  defaultSubFamily,
  families,
  allSubFamilies,
  articleTypes,
  units,
  entityTypes,
  activeArticles,
  canManage,
  isSubmitting,
  apiError,
  onCreate,
  onUpdate,
  onChangeStatus,
  onCancel
}: ArticleDetailsFormProps) {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";
  const [pendingStatus, setPendingStatus] = React.useState<ArticleStatus | null>(null);

  const activeArticleTypes = React.useMemo(
    () => articleTypes.filter((at) => at.statut === "ACTIF" || at.id === article?.type_article_id),
    [articleTypes, article?.type_article_id]
  );

  const activeUnits = React.useMemo(
    () => units.filter((u) => u.statut === "ACTIF" || u.id === article?.unite_id),
    [units, article?.unite_id]
  );

  const activeEntityTypes = React.useMemo(
    () =>
      entityTypes.filter(
        (et) => et.statut === "ACTIF" || et.id === article?.type_entite_indexation_id
      ),
    [entityTypes, article?.type_entite_indexation_id]
  );

  const initialFamilyId = article?.famille_id ?? defaultFamily?.id ?? families[0]?.id ?? "";
  const initialSubFamilyId =
    article?.sous_famille_id ??
    defaultSubFamily?.id ??
    allSubFamilies.find((sf) => sf.famille_id === initialFamilyId)?.id ??
    "";

  const form = useForm<ArticleFormValues>({
    resolver: zodResolver(articleFormSchema),
    defaultValues: {
      code: article?.code ?? "",
      type_article_id: article?.type_article_id ?? activeArticleTypes[0]?.id ?? "",
      designation_fr: article?.designation_fr ?? "",
      designation_ar: article?.designation_ar ?? "",
      famille_id: initialFamilyId,
      sous_famille_id: initialSubFamilyId,
      unite_id: article?.unite_id ?? activeUnits[0]?.id ?? "",
      type_entite_indexation_id: article?.type_entite_indexation_id ?? "",
      soumis_fodec: article?.soumis_fodec ?? false,
      prix_verrouille_facture: article?.prix_verrouille_facture ?? true,
      elements_lies_ids: article?.elements_lies_ids ?? []
    }
  });

  React.useEffect(() => {
    const famId = article?.famille_id ?? defaultFamily?.id ?? families[0]?.id ?? "";
    const sfId =
      article?.sous_famille_id ??
      defaultSubFamily?.id ??
      allSubFamilies.find((sf) => sf.famille_id === famId)?.id ??
      "";
    form.reset({
      code: article?.code ?? "",
      type_article_id: article?.type_article_id ?? activeArticleTypes[0]?.id ?? "",
      designation_fr: article?.designation_fr ?? "",
      designation_ar: article?.designation_ar ?? "",
      famille_id: famId,
      sous_famille_id: sfId,
      unite_id: article?.unite_id ?? activeUnits[0]?.id ?? "",
      type_entite_indexation_id: article?.type_entite_indexation_id ?? "",
      soumis_fodec: article?.soumis_fodec ?? false,
      prix_verrouille_facture: article?.prix_verrouille_facture ?? true,
      elements_lies_ids: article?.elements_lies_ids ?? []
    });
  }, [
    article,
    defaultFamily,
    defaultSubFamily,
    families,
    allSubFamilies,
    activeArticleTypes,
    activeUnits,
    mode,
    form
  ]);

  const watchedFamilyId = form.watch("famille_id");

  const filteredSubFamilies = React.useMemo(
    () => allSubFamilies.filter((sf) => sf.famille_id === watchedFamilyId),
    [allSubFamilies, watchedFamilyId]
  );

  React.useEffect(() => {
    const currentSf = form.getValues("sous_famille_id");
    if (!filteredSubFamilies.some((sf) => sf.id === currentSf)) {
      form.setValue("sous_famille_id", filteredSubFamilies[0]?.id ?? "");
    }
  }, [watchedFamilyId, filteredSubFamilies, form]);

  const linkableArticles = React.useMemo(
    () => activeArticles.filter((a) => a.id !== article?.id),
    [activeArticles, article?.id]
  );

  const onSubmit = async (values: ArticleFormValues) => {
    const indexEntityId =
      values.type_entite_indexation_id && values.type_entite_indexation_id.trim().length > 0
        ? values.type_entite_indexation_id.trim()
        : null;

    if (mode === "create") {
      await onCreate({
        code: values.code.trim().toUpperCase(),
        type_article_id: values.type_article_id,
        designation_fr: values.designation_fr.trim(),
        designation_ar: values.designation_ar?.trim() || null,
        famille_id: values.famille_id,
        sous_famille_id: values.sous_famille_id,
        unite_id: values.unite_id,
        type_entite_indexation_id: indexEntityId,
        soumis_fodec: values.soumis_fodec,
        prix_verrouille_facture: values.prix_verrouille_facture,
        elements_lies_ids: values.elements_lies_ids
      });
    } else if (article) {
      await onUpdate({
        id: article.id,
        code: values.code.trim().toUpperCase(),
        type_article_id: values.type_article_id,
        designation_fr: values.designation_fr.trim(),
        designation_ar: values.designation_ar?.trim() || null,
        famille_id: values.famille_id,
        sous_famille_id: values.sous_famille_id,
        unite_id: values.unite_id,
        type_entite_indexation_id: indexEntityId,
        soumis_fodec: values.soumis_fodec,
        prix_verrouille_facture: values.prix_verrouille_facture,
        elements_lies_ids: values.elements_lies_ids,
        version_lock: article.version_lock
      });
    }
  };

  const toggleTargetStatus: ArticleStatus =
    article?.statut === "ACTIF" ? "INACTIF" : "ACTIF";

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-lg">
              {mode === "create"
                ? t("referentials:catalog.panels.createArticleTitle")
                : t("referentials:catalog.panels.editArticleTitle", {
                    code: article?.code ?? ""
                  })}
            </CardTitle>
            {!canManage && (
              <CardDescription>{t("referentials:catalog.readOnlyNotice")}</CardDescription>
            )}
          </div>
          {mode === "edit" && article && (
            <Badge
              variant={
                article.statut === "ACTIF"
                  ? "success"
                  : article.statut === "OBSOLETE"
                    ? "danger"
                    : "secondary"
              }
            >
              {t(`referentials:catalog.status.${article.statut}`)}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {apiError && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {apiError}
          </div>
        )}

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="art-code" required>
                {t("referentials:catalog.fields.code")}
              </Label>
              <Input
                id="art-code"
                dir="ltr"
                className="font-mono uppercase tabular-nums"
                disabled={!canManage || isSubmitting}
                aria-required="true"
                {...form.register("code")}
              />
              {form.formState.errors.code && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="art-type" required>
                {t("referentials:catalog.fields.typeArticle")}
              </Label>
              <select
                id="art-type"
                disabled={!canManage || isSubmitting || activeArticleTypes.length === 0}
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                {...form.register("type_article_id")}
              >
                {activeArticleTypes.length === 0 && (
                  <option value="">
                    {t("referentials:catalog.fields.typeArticlePlaceholder")}
                  </option>
                )}
                {activeArticleTypes.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.code} — {isArabic && tp.libelle_ar ? tp.libelle_ar : tp.libelle_fr}
                  </option>
                ))}
              </select>
              {form.formState.errors.type_article_id && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="art-des-fr" required>
                {t("referentials:catalog.fields.designationFr")}
              </Label>
              <Input
                id="art-des-fr"
                disabled={!canManage || isSubmitting}
                aria-required="true"
                {...form.register("designation_fr")}
              />
              {form.formState.errors.designation_fr && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="art-des-ar">{t("referentials:catalog.fields.designationAr")}</Label>
              <Input
                id="art-des-ar"
                dir="rtl"
                disabled={!canManage || isSubmitting}
                {...form.register("designation_ar")}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="art-famille" required>
                {t("referentials:catalog.fields.famille")}
              </Label>
              <select
                id="art-famille"
                disabled={!canManage || isSubmitting}
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                {...form.register("famille_id")}
              >
                {families.map((fam) => (
                  <option key={fam.id} value={fam.id}>
                    {fam.code} — {isArabic && fam.libelle_ar ? fam.libelle_ar : fam.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="art-sf" required>
                {t("referentials:catalog.fields.sousFamille")}
              </Label>
              <select
                id="art-sf"
                disabled={!canManage || isSubmitting || filteredSubFamilies.length === 0}
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                {...form.register("sous_famille_id")}
              >
                {filteredSubFamilies.map((sf) => (
                  <option key={sf.id} value={sf.id}>
                    {sf.code} — {isArabic && sf.libelle_ar ? sf.libelle_ar : sf.libelle_fr}
                  </option>
                ))}
              </select>
              {form.formState.errors.sous_famille_id && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="art-unite" required>
                {t("referentials:catalog.fields.unite")}
              </Label>
              <select
                id="art-unite"
                disabled={!canManage || isSubmitting || activeUnits.length === 0}
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                {...form.register("unite_id")}
              >
                {activeUnits.length === 0 && (
                  <option value="">{t("referentials:catalog.fields.unitePlaceholder")}</option>
                )}
                {activeUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {isArabic && u.libelle_ar ? u.libelle_ar : u.libelle_fr}
                  </option>
                ))}
              </select>
              {activeUnits.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("referentials:catalog.fields.noUnitsHint")}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="art-index-entity">
                {t("referentials:catalog.fields.typeEntiteIndexation")}
              </Label>
              <select
                id="art-index-entity"
                disabled={!canManage || isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                {...form.register("type_entite_indexation_id")}
              >
                <option value="">{t("referentials:catalog.fields.globalPricingOption")}</option>
                {activeEntityTypes.map((et) => (
                  <option key={et.id} value={et.id}>
                    {et.code} — {isArabic && et.libelle_ar ? et.libelle_ar : et.libelle_fr}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                {t("referentials:catalog.fields.typeEntiteIndexationHint")}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="soumis_fodec"
              render={({ field }) => (
                <div className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                  <div className="space-y-0.5">
                    <Label htmlFor="art-fodec" className="cursor-pointer text-sm font-medium">
                      {t("referentials:catalog.fields.soumisFodec")}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {t("referentials:catalog.fields.soumisFodecHint")}
                    </p>
                  </div>
                  <Switch
                    id="art-fodec"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={!canManage || isSubmitting}
                  />
                </div>
              )}
            />

            <Controller
              control={form.control}
              name="prix_verrouille_facture"
              render={({ field }) => (
                <div className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                  <div className="space-y-0.5">
                    <Label htmlFor="art-lock" className="cursor-pointer text-sm font-medium">
                      {t("referentials:catalog.fields.prixVerrouilleFacture")}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      {t("referentials:catalog.fields.prixVerrouilleFactureHint")}
                    </p>
                  </div>
                  <Switch
                    id="art-lock"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    disabled={!canManage || isSubmitting}
                  />
                </div>
              )}
            />
          </div>

          {/* Linked articles multi-select */}
          <Controller
            control={form.control}
            name="elements_lies_ids"
            render={({ field }) => (
              <div className="space-y-2">
                <Label>{t("referentials:catalog.fields.elementsLies")}</Label>
                {linkableArticles.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t("referentials:catalog.fields.elementsLiesEmpty")}
                  </p>
                ) : (
                  <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-md border border-border p-2.5">
                    {linkableArticles.map((candidate) => {
                      const checked = field.value.includes(candidate.id);
                      const label =
                        isArabic && candidate.designation_ar
                          ? candidate.designation_ar
                          : candidate.designation_fr;
                      return (
                        <label
                          key={candidate.id}
                          className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted/60"
                        >
                          <Checkbox
                            checked={checked}
                            disabled={!canManage || isSubmitting}
                            onCheckedChange={(nextChecked) => {
                              if (nextChecked === true) {
                                field.onChange([...field.value, candidate.id]);
                              } else {
                                field.onChange(field.value.filter((x) => x !== candidate.id));
                              }
                            }}
                          />
                          <span dir="ltr" className="font-mono text-xs font-semibold tabular-nums">
                            {candidate.code}
                          </span>
                          <span className="truncate text-xs sm:text-sm">{label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          />

          <RequiredFieldsLegend />

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {mode === "edit" && article && canManage && (
                <>
                  <Button
                    type="button"
                    variant={article.statut === "ACTIF" ? "outline" : "default"}
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => setPendingStatus(toggleTargetStatus)}
                    className="gap-1.5"
                  >
                    <Power className="h-4 w-4" />
                    <span>
                      {article.statut === "ACTIF"
                        ? t("referentials:catalog.actions.deactivate")
                        : t("referentials:catalog.actions.activate")}
                    </span>
                  </Button>

                  {article.statut !== "OBSOLETE" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => setPendingStatus("OBSOLETE")}
                      className="gap-1.5 text-muted-foreground hover:text-destructive"
                    >
                      <Archive className="h-4 w-4" />
                      <span>{t("referentials:catalog.actions.markObsolete")}</span>
                    </Button>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
                {t("referentials:catalog.actions.cancel")}
              </Button>
              {canManage && (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? t("common:actions.saving")
                    : t("referentials:catalog.actions.save")}
                </Button>
              )}
            </div>
          </div>
        </form>
      </CardContent>

      {mode === "edit" && article && pendingStatus && (
        <AlertDialog
          open={pendingStatus !== null}
          onOpenChange={(open) => {
            if (!open) setPendingStatus(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {pendingStatus === "ACTIF"
                  ? t("referentials:catalog.statusDialog.activateTitle")
                  : pendingStatus === "OBSOLETE"
                    ? t("referentials:catalog.statusDialog.obsoleteTitle")
                    : t("referentials:catalog.statusDialog.deactivateTitle")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {pendingStatus === "ACTIF"
                  ? t("referentials:catalog.statusDialog.activateDescription", {
                      code: article.code
                    })
                  : pendingStatus === "OBSOLETE"
                    ? t("referentials:catalog.statusDialog.obsoleteDescription", {
                        code: article.code
                      })
                    : t("referentials:catalog.statusDialog.deactivateDescription", {
                        code: article.code
                      })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  const target = pendingStatus;
                  setPendingStatus(null);
                  void onChangeStatus(article.id, target, article.version_lock);
                }}
              >
                {t("referentials:catalog.statusDialog.confirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Card>
  );
}
