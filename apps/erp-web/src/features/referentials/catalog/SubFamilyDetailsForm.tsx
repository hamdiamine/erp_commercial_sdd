import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { Power } from "lucide-react";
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
  Textarea
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import type {
  ActiveStatus,
  ArticleFamily,
  ArticleSubFamily,
  CreateArticleSubFamilyInput,
  UpdateArticleSubFamilyInput
} from "../types.js";

const subFamilyFormSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,20}$/),
  famille_id: z.string().uuid(),
  parent_sous_famille_id: z.string().optional(),
  libelle_fr: z.string().trim().min(2).max(120),
  libelle_ar: z.string().trim().max(120).optional(),
  remise_max_pct: z
    .string()
    .trim()
    .refine((v) => {
      if (v === "") return true;
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(v)) return false;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 100;
    })
    .optional(),
  description: z.string().trim().max(2000).optional()
});

type SubFamilyFormValues = z.infer<typeof subFamilyFormSchema>;

interface SubFamilyDetailsFormProps {
  mode: "create" | "edit";
  subFamily?: ArticleSubFamily;
  defaultFamilyId?: string;
  defaultParentSubFamily?: ArticleSubFamily | null;
  families: readonly ArticleFamily[];
  allSubFamilies: readonly ArticleSubFamily[];
  canManage: boolean;
  isSubmitting: boolean;
  apiError: string | null;
  onCreate: (input: CreateArticleSubFamilyInput) => Promise<void>;
  onUpdate: (input: UpdateArticleSubFamilyInput) => Promise<void>;
  onToggleStatus: (id: string, nextStatus: ActiveStatus, versionLock: number) => Promise<void>;
  onCancel: () => void;
}

export function SubFamilyDetailsForm({
  mode,
  subFamily,
  defaultFamilyId,
  defaultParentSubFamily,
  families,
  allSubFamilies,
  canManage,
  isSubmitting,
  apiError,
  onCreate,
  onUpdate,
  onToggleStatus,
  onCancel
}: SubFamilyDetailsFormProps) {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const initialFamilyId = subFamily?.famille_id ?? defaultFamilyId ?? families[0]?.id ?? "";
  const initialParentId =
    subFamily?.parent_sous_famille_id ?? defaultParentSubFamily?.id ?? "";

  const form = useForm<SubFamilyFormValues>({
    resolver: zodResolver(subFamilyFormSchema),
    defaultValues: {
      code: subFamily?.code ?? "",
      famille_id: initialFamilyId,
      parent_sous_famille_id: initialParentId,
      libelle_fr: subFamily?.libelle_fr ?? "",
      libelle_ar: subFamily?.libelle_ar ?? "",
      remise_max_pct: subFamily?.remise_max_pct ?? "",
      description: subFamily?.description ?? ""
    }
  });

  React.useEffect(() => {
    form.reset({
      code: subFamily?.code ?? "",
      famille_id: subFamily?.famille_id ?? defaultFamilyId ?? families[0]?.id ?? "",
      parent_sous_famille_id:
        subFamily?.parent_sous_famille_id ?? defaultParentSubFamily?.id ?? "",
      libelle_fr: subFamily?.libelle_fr ?? "",
      libelle_ar: subFamily?.libelle_ar ?? "",
      remise_max_pct: subFamily?.remise_max_pct ?? "",
      description: subFamily?.description ?? ""
    });
  }, [subFamily, defaultFamilyId, defaultParentSubFamily, families, mode, form]);

  const watchedFamilyId = form.watch("famille_id");

  // Eligible parent sub-families: same famille_id, excluding self and any descendant
  const eligibleParents = React.useMemo(() => {
    return allSubFamilies.filter((sf) => {
      if (sf.famille_id !== watchedFamilyId) return false;
      if (mode === "edit" && subFamily) {
        if (sf.id === subFamily.id) return false;
        if (sf.path.includes(`/${subFamily.id}/`)) return false;
      }
      return true;
    });
  }, [allSubFamilies, watchedFamilyId, mode, subFamily]);

  // Reset parent_sous_famille_id if user switches family to one that doesn't contain current parent
  React.useEffect(() => {
    const currentParent = form.getValues("parent_sous_famille_id");
    if (currentParent && !eligibleParents.some((p) => p.id === currentParent)) {
      form.setValue("parent_sous_famille_id", "");
    }
  }, [watchedFamilyId, eligibleParents, form]);

  const onSubmit = async (values: SubFamilyFormValues) => {
    const parentId =
      values.parent_sous_famille_id && values.parent_sous_famille_id.trim().length > 0
        ? values.parent_sous_famille_id.trim()
        : null;
    const remise =
      values.remise_max_pct && values.remise_max_pct.trim().length > 0
        ? values.remise_max_pct.trim()
        : null;

    if (mode === "create") {
      await onCreate({
        code: values.code.trim().toUpperCase(),
        famille_id: values.famille_id,
        parent_sous_famille_id: parentId,
        libelle_fr: values.libelle_fr.trim(),
        libelle_ar: values.libelle_ar?.trim() || null,
        remise_max_pct: remise,
        description: values.description?.trim() || null
      });
    } else if (subFamily) {
      await onUpdate({
        id: subFamily.id,
        code: values.code.trim().toUpperCase(),
        famille_id: values.famille_id,
        parent_sous_famille_id: parentId,
        libelle_fr: values.libelle_fr.trim(),
        libelle_ar: values.libelle_ar?.trim() || null,
        remise_max_pct: remise,
        description: values.description?.trim() || null,
        version_lock: subFamily.version_lock
      });
    }
  };

  const nextStatus: ActiveStatus = subFamily?.statut === "ACTIF" ? "INACTIF" : "ACTIF";

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-lg">
              {mode === "create"
                ? defaultParentSubFamily
                  ? t("referentials:catalog.panels.createChildSubFamilyTitle", {
                      code: defaultParentSubFamily.code
                    })
                  : t("referentials:catalog.panels.createSubFamilyTitle")
                : t("referentials:catalog.panels.editSubFamilyTitle", {
                    code: subFamily?.code ?? ""
                  })}
            </CardTitle>
            {!canManage && (
              <CardDescription>{t("referentials:catalog.readOnlyNotice")}</CardDescription>
            )}
          </div>
          {mode === "edit" && subFamily && (
            <Badge variant={subFamily.statut === "ACTIF" ? "success" : "secondary"}>
              {t(`referentials:catalog.status.${subFamily.statut}`)}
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
              <Label htmlFor="sf-code" required>
                {t("referentials:catalog.fields.code")}
              </Label>
              <Input
                id="sf-code"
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
              <Label htmlFor="sf-famille" required>
                {t("referentials:catalog.fields.famille")}
              </Label>
              <select
                id="sf-famille"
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
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sf-parent">{t("referentials:catalog.fields.parentSubFamily")}</Label>
              <select
                id="sf-parent"
                disabled={!canManage || isSubmitting}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                {...form.register("parent_sous_famille_id")}
              >
                <option value="">{t("referentials:catalog.fields.noParentSubFamily")}</option>
                {eligibleParents.map((sf) => (
                  <option key={sf.id} value={sf.id}>
                    {sf.code} — {isArabic && sf.libelle_ar ? sf.libelle_ar : sf.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sf-remise">{t("referentials:catalog.fields.remiseMaxPct")}</Label>
              <Input
                id="sf-remise"
                dir="ltr"
                className="tabular-nums"
                placeholder="15.00"
                disabled={!canManage || isSubmitting}
                {...form.register("remise_max_pct")}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sf-libelle-fr" required>
                {t("referentials:catalog.fields.libelleFr")}
              </Label>
              <Input
                id="sf-libelle-fr"
                disabled={!canManage || isSubmitting}
                aria-required="true"
                {...form.register("libelle_fr")}
              />
              {form.formState.errors.libelle_fr && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sf-libelle-ar">{t("referentials:catalog.fields.libelleAr")}</Label>
              <Input
                id="sf-libelle-ar"
                dir="rtl"
                disabled={!canManage || isSubmitting}
                {...form.register("libelle_ar")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sf-description">{t("referentials:catalog.fields.description")}</Label>
            <Textarea
              id="sf-description"
              rows={3}
              disabled={!canManage || isSubmitting}
              {...form.register("description")}
            />
          </div>

          <RequiredFieldsLegend />

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {mode === "edit" && subFamily && canManage && (
                <Button
                  type="button"
                  variant={subFamily.statut === "ACTIF" ? "outline" : "default"}
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setConfirmOpen(true)}
                  className="gap-1.5"
                >
                  <Power className="h-4 w-4" />
                  <span>
                    {subFamily.statut === "ACTIF"
                      ? t("referentials:catalog.actions.deactivate")
                      : t("referentials:catalog.actions.activate")}
                  </span>
                </Button>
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

      {mode === "edit" && subFamily && (
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {nextStatus === "ACTIF"
                  ? t("referentials:catalog.statusDialog.activateTitle")
                  : t("referentials:catalog.statusDialog.deactivateTitle")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {nextStatus === "ACTIF"
                  ? t("referentials:catalog.statusDialog.activateDescription", {
                      code: subFamily.code
                    })
                  : t("referentials:catalog.statusDialog.deactivateDescription", {
                      code: subFamily.code
                    })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setConfirmOpen(false);
                  void onToggleStatus(subFamily.id, nextStatus, subFamily.version_lock);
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
