import * as React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Separator,
  Skeleton
} from "@repo/ui";
import { ErrorState } from "../../components/page-states.js";
import { RequiredFieldsLegend } from "../../components/required-fields-legend.js";
import {
  useCreateSupplierMutation,
  useSupplierQuery,
  useUpdateSupplierMutation
} from "../../features/inventory/hooks.js";
import { usePaymentTermsQuery } from "../../features/referentials/payment-terms-hooks.js";
import { ApiError } from "../../lib/api-client.js";

const supplierFormSchema = z
  .object({
    code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,30}$/),
    raison_sociale: z.string().trim().min(2).max(200),
    categorie_fournisseur: z.enum(["LOCAL", "ETRANGER", "ETAT", "AUTRE"]),
    matricule_fiscal: z.string().trim().max(30).optional(),
    registre_rne: z.string().trim().max(40).optional(),
    regime_tva: z.enum(["ASSUJETTI", "NON_ASSUJETTI", "SUSPENSION"]),
    delai_paiement_jours: z.number().int().min(0).max(365),
    devise_defaut: z.string().trim().length(3),
    modalite_paiement_id: z.string().optional(),
    email: z.union([z.string().trim().email().max(150), z.literal("")]).optional(),
    telephone: z.string().trim().max(30).optional(),
    adresse: z.string().trim().max(1000).optional(),
    ville: z.string().trim().max(100).optional(),
    code_postal: z.string().trim().max(20).optional(),
    pays: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(2000).optional()
  })
  .superRefine((val, ctx) => {
    if (
      (val.categorie_fournisseur === "LOCAL" || val.categorie_fournisseur === "ETAT") &&
      (!val.matricule_fiscal || val.matricule_fiscal.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["matricule_fiscal"],
        message: "ERR-FRN-TAX-ID-REQUIRED"
      });
    }
  });

type SupplierFormValues = z.infer<typeof supplierFormSchema>;

export function SupplierFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { t, i18n } = useTranslation(["inventory", "common", "errors"]);
  const isAr = i18n.language === "ar";

  const supplierQuery = useSupplierQuery(id ?? null);
  const paymentTermsQuery = usePaymentTermsQuery({ statut: "ACTIF" });
  const createMut = useCreateSupplierMutation();
  const updateMut = useUpdateSupplierMutation();

  const form = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierFormSchema),
    defaultValues: {
      code: "",
      raison_sociale: "",
      categorie_fournisseur: "LOCAL",
      matricule_fiscal: "",
      registre_rne: "",
      regime_tva: "ASSUJETTI",
      delai_paiement_jours: 30,
      devise_defaut: "TND",
      modalite_paiement_id: "",
      email: "",
      telephone: "",
      adresse: "",
      ville: "",
      code_postal: "",
      pays: "Tunisie",
      notes: ""
    }
  });

  React.useEffect(() => {
    if (!supplierQuery.data) return;
    const s = supplierQuery.data;
    form.reset({
      code: s.code,
      raison_sociale: s.raison_sociale,
      categorie_fournisseur: s.categorie_fournisseur,
      matricule_fiscal: s.matricule_fiscal ?? "",
      registre_rne: s.registre_rne ?? "",
      regime_tva: s.regime_tva,
      delai_paiement_jours: s.delai_paiement_jours,
      devise_defaut: s.devise_defaut,
      modalite_paiement_id: s.modalite_paiement_id ?? "",
      email: s.email ?? "",
      telephone: s.telephone ?? "",
      adresse: s.adresse ?? "",
      ville: s.ville ?? "",
      code_postal: s.code_postal ?? "",
      pays: s.pays ?? "Tunisie",
      notes: s.notes ?? ""
    });
  }, [supplierQuery.data, form]);

  const watchedCategory = form.watch("categorie_fournisseur");
  const isTaxIdRequired = watchedCategory === "LOCAL" || watchedCategory === "ETAT";
  const isSubmitting = createMut.isPending || updateMut.isPending;

  const resolveApiError = (err: unknown): string => {
    if (err instanceof ApiError) {
      const key = `errors:api.${err.code}`;
      const translated = t(key);
      return translated !== key ? translated : err.message;
    }
    return t("errors:api.UNKNOWN");
  };

  const onSubmit = async (values: SupplierFormValues) => {
    const payload = {
      code: values.code.trim().toUpperCase(),
      raison_sociale: values.raison_sociale.trim(),
      categorie_fournisseur: values.categorie_fournisseur,
      matricule_fiscal: values.matricule_fiscal?.trim() || null,
      registre_rne: values.registre_rne?.trim() || null,
      regime_tva: values.regime_tva,
      delai_paiement_jours: values.delai_paiement_jours,
      devise_defaut: values.devise_defaut.trim().toUpperCase(),
      modalite_paiement_id: values.modalite_paiement_id?.trim() || null,
      email: values.email?.trim() || null,
      telephone: values.telephone?.trim() || null,
      adresse: values.adresse?.trim() || null,
      ville: values.ville?.trim() || null,
      code_postal: values.code_postal?.trim() || null,
      pays: values.pays?.trim() || null,
      notes: values.notes?.trim() || null
    };

    try {
      if (isEdit && id) {
        await updateMut.mutateAsync({
          id,
          ...payload,
          ...(supplierQuery.data?.version_lock !== undefined
            ? { version_lock: supplierQuery.data.version_lock }
            : {})
        });
        toast.success(t("inventory:suppliers.toasts.updated"));
      } else {
        await createMut.mutateAsync(payload);
        toast.success(t("inventory:suppliers.toasts.created"));
      }
      navigate("/referentials/suppliers");
    } catch (err) {
      toast.error(resolveApiError(err));
    }
  };

  if (isEdit && supplierQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isEdit && supplierQuery.isError) {
    return <ErrorState onRetry={() => void supplierQuery.refetch()} />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon">
          <Link to="/referentials/suppliers" aria-label={t("common:actions.back")}>
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
        <div className="space-y-0.5 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {isEdit ? t("inventory:suppliers.editTitle") : t("inventory:suppliers.createTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEdit
              ? t("inventory:suppliers.editSubtitle")
              : t("inventory:suppliers.createSubtitle")}
          </p>
        </div>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("inventory:suppliers.sections.identity")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sup-code" required>
                {t("inventory:suppliers.fields.code")}
              </Label>
              <Input
                id="sup-code"
                dir="ltr"
                className="font-mono uppercase"
                aria-required="true"
                placeholder={t("inventory:suppliers.fields.codePlaceholder")}
                disabled={isSubmitting}
                {...form.register("code")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-name" required>
                {t("inventory:suppliers.fields.raisonSociale")}
              </Label>
              <Input
                id="sup-name"
                aria-required="true"
                placeholder={t("inventory:suppliers.fields.raisonSocialePlaceholder")}
                disabled={isSubmitting}
                {...form.register("raison_sociale")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-category" required>
                {t("inventory:suppliers.fields.categorie")}
              </Label>
              <select
                id="sup-category"
                aria-required="true"
                disabled={isSubmitting}
                {...form.register("categorie_fournisseur")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="LOCAL">{t("inventory:suppliers.categories.LOCAL")}</option>
                <option value="ETRANGER">{t("inventory:suppliers.categories.ETRANGER")}</option>
                <option value="ETAT">{t("inventory:suppliers.categories.ETAT")}</option>
                <option value="AUTRE">{t("inventory:suppliers.categories.AUTRE")}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-vat" required>
                {t("inventory:suppliers.fields.regimeTva")}
              </Label>
              <select
                id="sup-vat"
                aria-required="true"
                disabled={isSubmitting}
                {...form.register("regime_tva")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="ASSUJETTI">{t("inventory:suppliers.vatRegimes.ASSUJETTI")}</option>
                <option value="NON_ASSUJETTI">
                  {t("inventory:suppliers.vatRegimes.NON_ASSUJETTI")}
                </option>
                <option value="SUSPENSION">
                  {t("inventory:suppliers.vatRegimes.SUSPENSION")}
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-mf" required={isTaxIdRequired}>
                {t("inventory:suppliers.fields.matriculeFiscal")}
              </Label>
              <Input
                id="sup-mf"
                dir="ltr"
                className="font-mono tabular-nums"
                aria-required={isTaxIdRequired}
                placeholder={t("inventory:suppliers.fields.matriculeFiscalPlaceholder")}
                disabled={isSubmitting}
                {...form.register("matricule_fiscal")}
              />
              {form.formState.errors.matricule_fiscal && (
                <p className="text-xs text-destructive">
                  {t("errors:api.ERR-FRN-TAX-ID-REQUIRED")}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-rne">{t("inventory:suppliers.fields.registreRne")}</Label>
              <Input
                id="sup-rne"
                dir="ltr"
                className="font-mono tabular-nums"
                disabled={isSubmitting}
                {...form.register("registre_rne")}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("inventory:suppliers.sections.payment")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="sup-delay" required>
                {t("inventory:suppliers.fields.delaiPaiementJours")}
              </Label>
              <Input
                id="sup-delay"
                type="number"
                min={0}
                max={365}
                dir="ltr"
                className="tabular-nums"
                aria-required="true"
                disabled={isSubmitting}
                {...form.register("delai_paiement_jours", { valueAsNumber: true })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-currency" required>
                {t("inventory:suppliers.fields.deviseDefaut")}
              </Label>
              <Input
                id="sup-currency"
                dir="ltr"
                maxLength={3}
                className="font-mono uppercase"
                aria-required="true"
                disabled={isSubmitting}
                {...form.register("devise_defaut")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-term">{t("inventory:suppliers.fields.modalitePaiement")}</Label>
              <select
                id="sup-term"
                disabled={isSubmitting}
                {...form.register("modalite_paiement_id")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{t("inventory:suppliers.fields.noPaymentTerm")}</option>
                {(paymentTermsQuery.data ?? []).map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.code} — {isAr && pt.libelle_ar ? pt.libelle_ar : pt.libelle_fr}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("inventory:suppliers.sections.contact")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sup-email">{t("inventory:suppliers.fields.email")}</Label>
              <Input
                id="sup-email"
                type="email"
                dir="ltr"
                disabled={isSubmitting}
                {...form.register("email")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-phone">{t("inventory:suppliers.fields.telephone")}</Label>
              <Input
                id="sup-phone"
                dir="ltr"
                className="tabular-nums"
                disabled={isSubmitting}
                {...form.register("telephone")}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sup-address">{t("inventory:suppliers.fields.adresse")}</Label>
              <Input id="sup-address" disabled={isSubmitting} {...form.register("adresse")} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-city">{t("inventory:suppliers.fields.ville")}</Label>
              <Input id="sup-city" disabled={isSubmitting} {...form.register("ville")} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sup-zip">{t("inventory:suppliers.fields.codePostal")}</Label>
                <Input
                  id="sup-zip"
                  dir="ltr"
                  className="tabular-nums"
                  disabled={isSubmitting}
                  {...form.register("code_postal")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-country">{t("inventory:suppliers.fields.pays")}</Label>
                <Input id="sup-country" disabled={isSubmitting} {...form.register("pays")} />
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sup-notes">{t("inventory:suppliers.fields.notes")}</Label>
              <Input id="sup-notes" disabled={isSubmitting} {...form.register("notes")} />
            </div>
          </CardContent>
        </Card>

        <RequiredFieldsLegend />

        <Separator />

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" asChild disabled={isSubmitting}>
            <Link to="/referentials/suppliers">{t("common:actions.cancel")}</Link>
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t("common:actions.saving") : t("common:actions.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
