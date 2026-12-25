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
import { useVocabulariesByTypeCodeQuery } from "../catalog-hooks.js";
import { useResolveCharacteristicProfileQuery } from "../characteristic-profiles-hooks.js";
import { useVocabularyChildrenQuery } from "../vocabularies-hooks.js";
import type {
  ArticleCharacteristicInput,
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
  marque_id: z.string().optional(),
  modele_id: z.string().optional(),
  designation_fr: z.string().trim().min(2).max(200),
  designation_ar: z.string().trim().max(200).optional(),
  famille_id: z.string().uuid(),
  sous_famille_id: z.string().uuid(),
  unite_id: z.string().uuid(),
  type_entite_indexation_id: z.string().optional(),
  soumis_fodec: z.boolean(),
  prix_verrouille_facture: z.boolean(),
  elements_lies_ids: z.array(z.string().uuid()),
  mode_gestion_stock: z.enum(["NON_STOCKE", "QUANTITE", "SERIE"]),
  politique_stock_negatif: z.enum(["HERITE_TENANT", "BLOQUE", "ALERTE", "AUTORISE"]),
  seuil_alerte_stock: z.string().trim().optional(),
  stock_securite: z.string().trim().optional()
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
  const { t, i18n } = useTranslation(["referentials", "inventory", "common", "errors"]);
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
  const initialFamilyObj = families.find((f) => f.id === initialFamilyId);
  const initialNatureCode = initialFamilyObj?.nature.code.toUpperCase() ?? "";
  const defaultCreateStockMode: "NON_STOCKE" | "QUANTITE" =
    ["BIEN", "MARCHANDISE", "PRODUIT_FINI", "MATERIEL"].includes(initialNatureCode)
      ? "QUANTITE"
      : "NON_STOCKE";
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
      marque_id: article?.marque_id ?? "",
      modele_id: article?.modele_id ?? "",
      designation_fr: article?.designation_fr ?? "",
      designation_ar: article?.designation_ar ?? "",
      famille_id: initialFamilyId,
      sous_famille_id: initialSubFamilyId,
      unite_id: article?.unite_id ?? activeUnits[0]?.id ?? "",
      type_entite_indexation_id: article?.type_entite_indexation_id ?? "",
      soumis_fodec: article?.soumis_fodec ?? false,
      prix_verrouille_facture: article?.prix_verrouille_facture ?? true,
      elements_lies_ids: article?.elements_lies_ids ?? [],
      mode_gestion_stock: article?.mode_gestion_stock ?? (mode === "create" ? defaultCreateStockMode : "NON_STOCKE"),
      politique_stock_negatif: article?.politique_stock_negatif ?? "HERITE_TENANT",
      seuil_alerte_stock: article?.seuil_alerte_stock ?? "",
      stock_securite: article?.stock_securite ?? ""
    }
  });

  // In-memory map of characteristic values keyed by type_caracteristique_id (zero re-entry UX)
  const [charValues, setCharValues] = React.useState<
    Record<string, { valeur_texte: string; valeur_vocabulaire_id: string }>
  >(() => {
    const initial: Record<string, { valeur_texte: string; valeur_vocabulaire_id: string }> = {};
    for (const c of article?.caracteristiques ?? []) {
      initial[c.type_caracteristique_id] = {
        valeur_texte: c.valeur_texte ?? "",
        valeur_vocabulaire_id: c.valeur_vocabulaire_id ?? ""
      };
    }
    return initial;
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
      marque_id: article?.marque_id ?? "",
      modele_id: article?.modele_id ?? "",
      designation_fr: article?.designation_fr ?? "",
      designation_ar: article?.designation_ar ?? "",
      famille_id: famId,
      sous_famille_id: sfId,
      unite_id: article?.unite_id ?? activeUnits[0]?.id ?? "",
      type_entite_indexation_id: article?.type_entite_indexation_id ?? "",
      soumis_fodec: article?.soumis_fodec ?? false,
      prix_verrouille_facture: article?.prix_verrouille_facture ?? true,
      elements_lies_ids: article?.elements_lies_ids ?? [],
      mode_gestion_stock:
        article?.mode_gestion_stock ?? (mode === "create" ? defaultCreateStockMode : "NON_STOCKE"),
      politique_stock_negatif: article?.politique_stock_negatif ?? "HERITE_TENANT",
      seuil_alerte_stock: article?.seuil_alerte_stock ?? "",
      stock_securite: article?.stock_securite ?? ""
    });
    const nextCharMap: Record<string, { valeur_texte: string; valeur_vocabulaire_id: string }> = {};
    for (const c of article?.caracteristiques ?? []) {
      nextCharMap[c.type_caracteristique_id] = {
        valeur_texte: c.valeur_texte ?? "",
        valeur_vocabulaire_id: c.valeur_vocabulaire_id ?? ""
      };
    }
    setCharValues(nextCharMap);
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
  const watchedTypeArticleId = form.watch("type_article_id");
  const watchedMarqueId = form.watch("marque_id") ?? "";
  const watchedModeleId = form.watch("modele_id") ?? "";
  const watchedStockMode = form.watch("mode_gestion_stock");

  // Cascade TYPE_ARTICLE -> MARQUE -> MODELE
  const allBrandsQuery = useVocabulariesByTypeCodeQuery("MARQUE");
  const brandChildrenQuery = useVocabularyChildrenQuery(watchedTypeArticleId || null, {
    typeCode: "MARQUE",
    statut: "ACTIF"
  });
  const modelChildrenQuery = useVocabularyChildrenQuery(watchedMarqueId || null, {
    typeCode: "MODELE",
    statut: "ACTIF"
  });

  const brandOptions = React.useMemo(() => {
    const base =
      watchedTypeArticleId && (brandChildrenQuery.data?.length ?? 0) > 0
        ? (brandChildrenQuery.data ?? [])
        : (allBrandsQuery.data ?? []).filter(
            (b) => b.statut === "ACTIF" || b.id === article?.marque_id
          );
    if (
      article?.marque &&
      watchedTypeArticleId === article.type_article_id &&
      !base.some((b) => b.id === article.marque?.id)
    ) {
      return [article.marque, ...base];
    }
    return base;
  }, [
    watchedTypeArticleId,
    brandChildrenQuery.data,
    allBrandsQuery.data,
    article?.marque_id,
    article?.marque,
    article?.type_article_id
  ]);

  const modelOptions = React.useMemo(() => {
    if (!watchedMarqueId) return [];
    const base = modelChildrenQuery.data ?? [];
    if (
      article?.modele &&
      watchedMarqueId === article.marque_id &&
      !base.some((m) => m.id === article.modele?.id)
    ) {
      return [article.modele, ...base];
    }
    return base;
  }, [watchedMarqueId, modelChildrenQuery.data, article?.modele, article?.marque_id]);

  // Reset modele_id only when marque_id is cleared or when hierarchy list is definitively loaded
  // for a brand different from the hydrated article's brand
  React.useEffect(() => {
    if (!watchedMarqueId) {
      if (form.getValues("modele_id")) {
        form.setValue("modele_id", "");
      }
      return;
    }
    if (
      modelChildrenQuery.isSuccess &&
      !modelChildrenQuery.isFetching &&
      watchedMarqueId !== article?.marque_id
    ) {
      const currentModel = form.getValues("modele_id");
      if (currentModel && !modelOptions.some((m) => m.id === currentModel)) {
        form.setValue("modele_id", "");
      }
    }
  }, [
    watchedMarqueId,
    article?.marque_id,
    modelChildrenQuery.isSuccess,
    modelChildrenQuery.isFetching,
    modelOptions,
    form
  ]);

  // Dynamic characteristic profile resolution
  const resolvedProfileQuery = useResolveCharacteristicProfileQuery({
    typeArticleId: watchedTypeArticleId || null,
    marqueId: watchedMarqueId || null,
    modeleId: watchedMarqueId && watchedModeleId ? watchedModeleId : null,
    enabled: Boolean(watchedTypeArticleId)
  });

  const resolvedLines = resolvedProfileQuery.data?.lignes ?? [];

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
    const marqueId =
      values.marque_id && values.marque_id.trim().length > 0 ? values.marque_id.trim() : null;
    const modeleId =
      marqueId && values.modele_id && values.modele_id.trim().length > 0
        ? values.modele_id.trim()
        : null;

    const caracteristiques: ArticleCharacteristicInput[] = resolvedLines
      .map((line) => {
        const entry = charValues[line.type_caracteristique_id];
        if (line.saisie_libre) {
          const val = entry?.valeur_texte?.trim() || null;
          if (!val) return null;
          return {
            type_caracteristique_id: line.type_caracteristique_id,
            valeur_texte: val,
            valeur_vocabulaire_id: null
          };
        }
        const vocabId = entry?.valeur_vocabulaire_id || null;
        if (!vocabId) return null;
        return {
          type_caracteristique_id: line.type_caracteristique_id,
          valeur_texte: null,
          valeur_vocabulaire_id: vocabId
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);

    const seuilAlerte =
      values.mode_gestion_stock !== "NON_STOCKE" && values.seuil_alerte_stock?.trim()
        ? values.seuil_alerte_stock.trim()
        : null;
    const stockSecurite =
      values.mode_gestion_stock !== "NON_STOCKE" && values.stock_securite?.trim()
        ? values.stock_securite.trim()
        : null;

    if (mode === "create") {
      await onCreate({
        code: values.code.trim().toUpperCase(),
        type_article_id: values.type_article_id,
        marque_id: marqueId,
        modele_id: modeleId,
        designation_fr: values.designation_fr.trim(),
        designation_ar: values.designation_ar?.trim() || null,
        famille_id: values.famille_id,
        sous_famille_id: values.sous_famille_id,
        unite_id: values.unite_id,
        type_entite_indexation_id: indexEntityId,
        soumis_fodec: values.soumis_fodec,
        prix_verrouille_facture: values.prix_verrouille_facture,
        elements_lies_ids: values.elements_lies_ids,
        mode_gestion_stock: values.mode_gestion_stock,
        politique_stock_negatif: values.politique_stock_negatif,
        seuil_alerte_stock: seuilAlerte,
        stock_securite: stockSecurite,
        caracteristiques
      });
    } else if (article) {
      await onUpdate({
        id: article.id,
        code: values.code.trim().toUpperCase(),
        type_article_id: values.type_article_id,
        marque_id: marqueId,
        modele_id: modeleId,
        designation_fr: values.designation_fr.trim(),
        designation_ar: values.designation_ar?.trim() || null,
        famille_id: values.famille_id,
        sous_famille_id: values.sous_famille_id,
        unite_id: values.unite_id,
        type_entite_indexation_id: indexEntityId,
        soumis_fodec: values.soumis_fodec,
        prix_verrouille_facture: values.prix_verrouille_facture,
        elements_lies_ids: values.elements_lies_ids,
        mode_gestion_stock: values.mode_gestion_stock,
        politique_stock_negatif: values.politique_stock_negatif,
        seuil_alerte_stock: seuilAlerte,
        stock_securite: stockSecurite,
        caracteristiques,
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
              <Controller
                control={form.control}
                name="type_article_id"
                render={({ field }) => (
                  <select
                    id="art-type"
                    disabled={!canManage || isSubmitting || activeArticleTypes.length === 0}
                    aria-required="true"
                    value={field.value ?? ""}
                    onChange={(e) => {
                      const nextTypeId = e.target.value;
                      field.onChange(nextTypeId);
                      if (nextTypeId !== watchedTypeArticleId) {
                        form.setValue("marque_id", "");
                        form.setValue("modele_id", "");
                      }
                    }}
                    onBlur={field.onBlur}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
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
                )}
              />
              {form.formState.errors.type_article_id && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>
          </div>

          {/* Cascading Marque & Modèle */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="art-marque">{t("referentials:catalog.fields.marque")}</Label>
              <Controller
                control={form.control}
                name="marque_id"
                render={({ field }) => (
                  <select
                    id="art-marque"
                    disabled={!canManage || isSubmitting || !watchedTypeArticleId}
                    value={field.value ?? ""}
                    onChange={(e) => {
                      const nextBrandId = e.target.value;
                      field.onChange(nextBrandId);
                      if (nextBrandId !== watchedMarqueId) {
                        form.setValue("modele_id", "");
                      }
                    }}
                    onBlur={field.onBlur}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    <option value="">{t("referentials:catalog.fields.marquePlaceholder")}</option>
                    {brandOptions.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {isArabic && b.libelle_ar ? b.libelle_ar : b.libelle_fr}
                      </option>
                    ))}
                  </select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="art-modele">{t("referentials:catalog.fields.modele")}</Label>
              <Controller
                control={form.control}
                name="modele_id"
                render={({ field }) => (
                  <select
                    id="art-modele"
                    disabled={!canManage || isSubmitting || !watchedMarqueId}
                    value={field.value ?? ""}
                    onChange={(e) => field.onChange(e.target.value)}
                    onBlur={field.onBlur}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    <option value="">{t("referentials:catalog.fields.modelePlaceholder")}</option>
                    {modelOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} — {isArabic && m.libelle_ar ? m.libelle_ar : m.libelle_fr}
                      </option>
                    ))}
                  </select>
                )}
              />
              {!watchedMarqueId && (
                <p className="text-xs text-muted-foreground">
                  {t("referentials:catalog.fields.modeleDisabledHint")}
                </p>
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

          <Separator />

          {/* Stock Management Section */}
          <div className="space-y-3 rounded-md border border-border bg-muted/20 p-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-foreground">
                {t("inventory:stock.articleSection.title")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("inventory:stock.articleSection.subtitle")}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="art-mode-gestion-stock">
                  {t("inventory:stock.articleSection.managementMode")}
                </Label>
                <select
                  id="art-mode-gestion-stock"
                  disabled={!canManage || isSubmitting}
                  {...form.register("mode_gestion_stock")}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="NON_STOCKE">
                    {t("inventory:stock.articleSection.modes.NON_STOCKE")}
                  </option>
                  <option value="QUANTITE">
                    {t("inventory:stock.articleSection.modes.QUANTITE")}
                  </option>
                  <option value="SERIE">
                    {t("inventory:stock.articleSection.modes.SERIE")}
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="art-politique-stock-negatif">
                  {t("inventory:stock.articleSection.negativePolicy")}
                </Label>
                <select
                  id="art-politique-stock-negatif"
                  disabled={!canManage || isSubmitting || watchedStockMode === "NON_STOCKE"}
                  {...form.register("politique_stock_negatif")}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="HERITE_TENANT">
                    {t("inventory:stock.articleSection.policies.HERITE_TENANT")}
                  </option>
                  <option value="BLOQUE">
                    {t("inventory:stock.articleSection.policies.BLOQUE")}
                  </option>
                  <option value="ALERTE">
                    {t("inventory:stock.articleSection.policies.ALERTE")}
                  </option>
                  <option value="AUTORISE">
                    {t("inventory:stock.articleSection.policies.AUTORISE")}
                  </option>
                </select>
              </div>

              {watchedStockMode !== "NON_STOCKE" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="art-seuil-alerte-stock">
                      {t("inventory:stock.articleSection.alertThreshold")}
                    </Label>
                    <Input
                      id="art-seuil-alerte-stock"
                      type="number"
                      step="0.001"
                      min="0"
                      dir="ltr"
                      className="tabular-nums"
                      disabled={!canManage || isSubmitting}
                      {...form.register("seuil_alerte_stock")}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="art-stock-securite">
                      {t("inventory:stock.articleSection.safetyStock")}
                    </Label>
                    <Input
                      id="art-stock-securite"
                      type="number"
                      step="0.001"
                      min="0"
                      dir="ltr"
                      className="tabular-nums"
                      disabled={!canManage || isSubmitting}
                      {...form.register("stock_securite")}
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          <Separator />

          {/* Dynamic Technical Characteristics Section */}
          <div className="space-y-3 rounded-md border border-border bg-muted/20 p-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-foreground">
                {t("referentials:catalog.fields.characteristicsSectionTitle")}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("referentials:catalog.fields.characteristicsSectionSubtitle")}
              </p>
            </div>

            {resolvedProfileQuery.isLoading ? (
              <p className="text-xs text-muted-foreground">
                {t("referentials:catalog.fields.characteristicsLoading")}
              </p>
            ) : resolvedLines.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("referentials:catalog.fields.characteristicsEmpty")}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {resolvedLines.map((line) => {
                  const fieldId = `art-char-${line.type_caracteristique_id}`;
                  const labelText =
                    isArabic && line.type_caracteristique.libelle_ar
                      ? line.type_caracteristique.libelle_ar
                      : line.type_caracteristique.libelle_fr;
                  const entry = charValues[line.type_caracteristique_id] ?? {
                    valeur_texte: "",
                    valeur_vocabulaire_id: ""
                  };

                  return (
                    <div key={line.type_caracteristique_id} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <Label htmlFor={fieldId} required={line.obligatoire}>
                          {labelText}
                        </Label>
                        <Badge variant="outline" className="text-[10px] font-normal">
                          {t(`referentials:catalog.fields.characteristicSource.${line.source_level}`)}
                        </Badge>
                      </div>

                      {line.saisie_libre ? (
                        <div className="relative flex items-center">
                          <Input
                            id={fieldId}
                            disabled={!canManage || isSubmitting}
                            aria-required={line.obligatoire}
                            value={entry.valeur_texte}
                            maxLength={255}
                            onChange={(e) =>
                              setCharValues((prev) => ({
                                ...prev,
                                [line.type_caracteristique_id]: {
                                  valeur_texte: e.target.value,
                                  valeur_vocabulaire_id: ""
                                }
                              }))
                            }
                            className={line.unite_affichage ? "pe-16" : undefined}
                          />
                          {line.unite_affichage && (
                            <span
                              dir="ltr"
                              className="pointer-events-none absolute end-3 text-xs font-medium text-muted-foreground"
                            >
                              {line.unite_affichage}
                            </span>
                          )}
                        </div>
                      ) : (
                        <select
                          id={fieldId}
                          disabled={!canManage || isSubmitting}
                          aria-required={line.obligatoire}
                          value={entry.valeur_vocabulaire_id}
                          onChange={(e) =>
                            setCharValues((prev) => ({
                              ...prev,
                              [line.type_caracteristique_id]: {
                                valeur_texte: "",
                                valeur_vocabulaire_id: e.target.value
                              }
                            }))
                          }
                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                        >
                          <option value="">
                            {t("referentials:catalog.fields.characteristicsSelectPlaceholder")}
                          </option>
                          {line.vocabulary_options.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.code} — {isArabic && opt.libelle_ar ? opt.libelle_ar : opt.libelle_fr}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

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
