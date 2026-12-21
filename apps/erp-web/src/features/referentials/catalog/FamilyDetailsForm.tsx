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
  Separator
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import type {
  ActiveStatus,
  ArticleFamily,
  CreateArticleFamilyInput,
  UpdateArticleFamilyInput,
  VatRate,
  Vocabulary
} from "../types.js";

const familyFormSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,20}$/),
  nature_id: z.string().uuid(),
  libelle_fr: z.string().trim().min(2).max(120),
  libelle_ar: z.string().trim().max(120).optional(),
  tva_defaut_id: z.string().uuid(),
  compte_produit: z.string().trim().regex(/^\d{6,12}$/),
  axe_analytique_code: z.string().trim().max(30).optional()
});

type FamilyFormValues = z.infer<typeof familyFormSchema>;

interface FamilyDetailsFormProps {
  mode: "create" | "edit";
  family?: ArticleFamily;
  familyNatures: readonly Vocabulary[];
  vatRates: readonly VatRate[];
  canManage: boolean;
  isSubmitting: boolean;
  apiError: string | null;
  onCreate: (input: CreateArticleFamilyInput) => Promise<void>;
  onUpdate: (input: UpdateArticleFamilyInput) => Promise<void>;
  onToggleStatus: (id: string, nextStatus: ActiveStatus, versionLock: number) => Promise<void>;
  onCancel: () => void;
}

export function FamilyDetailsForm({
  mode,
  family,
  familyNatures,
  vatRates,
  canManage,
  isSubmitting,
  apiError,
  onCreate,
  onUpdate,
  onToggleStatus,
  onCancel
}: FamilyDetailsFormProps) {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const activeNatures = React.useMemo(
    () => familyNatures.filter((n) => n.statut === "ACTIF" || n.id === family?.nature_id),
    [familyNatures, family?.nature_id]
  );

  const activeVatRates = React.useMemo(
    () => vatRates.filter((v) => v.statut === "ACTIF" || v.id === family?.tva_defaut_id),
    [vatRates, family?.tva_defaut_id]
  );

  const defaultVatId = React.useMemo(
    () => activeVatRates.find((v) => v.taux === "19.00")?.id ?? activeVatRates[0]?.id ?? "",
    [activeVatRates]
  );

  const form = useForm<FamilyFormValues>({
    resolver: zodResolver(familyFormSchema),
    defaultValues: {
      code: family?.code ?? "",
      nature_id: family?.nature_id ?? activeNatures[0]?.id ?? "",
      libelle_fr: family?.libelle_fr ?? "",
      libelle_ar: family?.libelle_ar ?? "",
      tva_defaut_id: family?.tva_defaut_id ?? defaultVatId,
      compte_produit: family?.compte_produit ?? "706100",
      axe_analytique_code: family?.axe_analytique_code ?? ""
    }
  });

  React.useEffect(() => {
    form.reset({
      code: family?.code ?? "",
      nature_id: family?.nature_id ?? activeNatures[0]?.id ?? "",
      libelle_fr: family?.libelle_fr ?? "",
      libelle_ar: family?.libelle_ar ?? "",
      tva_defaut_id: family?.tva_defaut_id ?? defaultVatId,
      compte_produit: family?.compte_produit ?? "706100",
      axe_analytique_code: family?.axe_analytique_code ?? ""
    });
  }, [family, activeNatures, defaultVatId, mode, form]);

  const onSubmit = async (values: FamilyFormValues) => {
    if (mode === "create") {
      await onCreate({
        code: values.code.trim().toUpperCase(),
        nature_id: values.nature_id,
        libelle_fr: values.libelle_fr.trim(),
        libelle_ar: values.libelle_ar?.trim() || null,
        tva_defaut_id: values.tva_defaut_id,
        compte_produit: values.compte_produit.trim(),
        axe_analytique_code: values.axe_analytique_code?.trim() || null
      });
    } else if (family) {
      await onUpdate({
        id: family.id,
        code: values.code.trim().toUpperCase(),
        nature_id: values.nature_id,
        libelle_fr: values.libelle_fr.trim(),
        libelle_ar: values.libelle_ar?.trim() || null,
        tva_defaut_id: values.tva_defaut_id,
        compte_produit: values.compte_produit.trim(),
        axe_analytique_code: values.axe_analytique_code?.trim() || null,
        version_lock: family.version_lock
      });
    }
  };

  const nextStatus: ActiveStatus = family?.statut === "ACTIF" ? "INACTIF" : "ACTIF";

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-lg">
              {mode === "create"
                ? t("referentials:catalog.panels.createFamilyTitle")
                : t("referentials:catalog.panels.editFamilyTitle", { code: family?.code ?? "" })}
            </CardTitle>
            {!canManage && (
              <CardDescription>{t("referentials:catalog.readOnlyNotice")}</CardDescription>
            )}
          </div>
          {mode === "edit" && family && (
            <Badge variant={family.statut === "ACTIF" ? "success" : "secondary"}>
              {t(`referentials:catalog.status.${family.statut}`)}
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
              <Label htmlFor="fam-code" required>
                {t("referentials:catalog.fields.code")}
              </Label>
              <Input
                id="fam-code"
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
              <Label htmlFor="fam-nature" required>
                {t("referentials:catalog.fields.nature")}
              </Label>
              <select
                id="fam-nature"
                disabled={!canManage || isSubmitting || activeNatures.length === 0}
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                {...form.register("nature_id")}
              >
                {activeNatures.length === 0 && (
                  <option value="">{t("referentials:catalog.fields.naturePlaceholder")}</option>
                )}
                {activeNatures.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.code} — {isArabic && n.libelle_ar ? n.libelle_ar : n.libelle_fr}
                  </option>
                ))}
              </select>
              {form.formState.errors.nature_id && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fam-libelle-fr" required>
                {t("referentials:catalog.fields.libelleFr")}
              </Label>
              <Input
                id="fam-libelle-fr"
                disabled={!canManage || isSubmitting}
                aria-required="true"
                {...form.register("libelle_fr")}
              />
              {form.formState.errors.libelle_fr && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fam-libelle-ar">{t("referentials:catalog.fields.libelleAr")}</Label>
              <Input
                id="fam-libelle-ar"
                dir="rtl"
                disabled={!canManage || isSubmitting}
                {...form.register("libelle_ar")}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="fam-tva" required>
                {t("referentials:catalog.fields.tauxTvaDefaut")}
              </Label>
              <select
                id="fam-tva"
                disabled={!canManage || isSubmitting || activeVatRates.length === 0}
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                {...form.register("tva_defaut_id")}
              >
                {activeVatRates.length === 0 && (
                  <option value="">{t("referentials:catalog.fields.tvaDefautPlaceholder")}</option>
                )}
                {activeVatRates.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} ({v.taux} %) — {isArabic && v.libelle_ar ? v.libelle_ar : v.libelle}
                  </option>
                ))}
              </select>
              {form.formState.errors.tva_defaut_id && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fam-compte" required>
                {t("referentials:catalog.fields.compteProduit")}
              </Label>
              <Input
                id="fam-compte"
                dir="ltr"
                className="font-mono tabular-nums"
                placeholder="706100"
                disabled={!canManage || isSubmitting}
                aria-required="true"
                {...form.register("compte_produit")}
              />
              {form.formState.errors.compte_produit && (
                <p className="text-xs text-destructive">{t("errors:validation.required")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fam-axe">{t("referentials:catalog.fields.axeAnalytique")}</Label>
              <Input
                id="fam-axe"
                dir="ltr"
                className="font-mono"
                disabled={!canManage || isSubmitting}
                {...form.register("axe_analytique_code")}
              />
            </div>
          </div>

          <RequiredFieldsLegend />

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {mode === "edit" && family && canManage && (
                <Button
                  type="button"
                  variant={family.statut === "ACTIF" ? "outline" : "default"}
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setConfirmOpen(true)}
                  className="gap-1.5"
                >
                  <Power className="h-4 w-4" />
                  <span>
                    {family.statut === "ACTIF"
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

      {mode === "edit" && family && (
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
                      code: family.code
                    })
                  : t("referentials:catalog.statusDialog.deactivateDescription", {
                      code: family.code
                    })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setConfirmOpen(false);
                  void onToggleStatus(family.id, nextStatus, family.version_lock);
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
