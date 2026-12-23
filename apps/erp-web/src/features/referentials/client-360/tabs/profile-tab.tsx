import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Save } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Skeleton,
  Switch,
  Textarea
} from "@repo/ui";
import { ErrorState } from "../../../../components/page-states.js";
import { RequiredFieldsLegend } from "../../../../components/required-fields-legend.js";
import { usePermissions } from "../../../auth/use-permissions.js";
import { useCustomerCategoriesQuery } from "../../customer-categories-hooks.js";
import { useCustomerQuery, useUpdateCustomerMutation } from "../../customers-hooks.js";
import { usePaymentTermsQuery } from "../../payment-terms-hooks.js";
import { useSectorsListQuery } from "../../sectors-hooks.js";
import { ApiError } from "../../../../lib/api-client.js";

const TND_AMOUNT_REGEX = /^\d+([.,]\d{1,3})?$/;

function normalizeToMillimes(raw: string): string {
  const trimmed = raw.trim().replace(",", ".");
  const [intPart = "0", decPart = ""] = trimmed.split(".");
  return `${intPart}.${decPart.padEnd(3, "0").slice(0, 3)}`;
}

const profileSchema = z.object({
  type_client: z.enum(["MORALE", "PHYSIQUE", "ADMINISTRATION_PUBLIQUE"]),
  raison_sociale: z.string().trim().min(2).max(200),
  matricule_fiscal: z.string().trim().min(1).max(30),
  registre_rne: z.string().trim().max(40).optional(),
  email_facturation: z.string().trim().email().max(150),
  telephone: z.string().trim().min(4).max(30),
  adresse: z.string().trim().min(2).max(1000),
  categorie_client_id: z.string().uuid(),
  niveau_risque: z.enum(["SOLVABLE", "MOYENNEMENT_SOLVABLE", "A_RISQUE", "PONCTUEL"]),
  secteur_zone_id: z.string().uuid(),
  modalite_paiement_id: z.string().optional(),
  encours_autorise_tnd: z.string().trim().regex(TND_AMOUNT_REGEX),
  exonere_tva: z.boolean(),
  fodec_exempt: z.boolean(),
  stamp_duty_exempt: z.boolean(),
  vat_suspension_cert_number: z.string().trim().max(80).optional(),
  vat_suspension_po_ref: z.string().trim().max(80).optional(),
  vat_suspension_valid_from: z.string().optional(),
  vat_suspension_valid_until: z.string().optional()
});

type ProfileFormValues = z.infer<typeof profileSchema>;

interface ProfileTabProps {
  clientId: string;
  enabled: boolean;
  onUpdated: () => void;
}

export function ProfileTab({ clientId, enabled, onUpdated }: ProfileTabProps) {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isAr = i18n.language === "ar";
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("customers:manage");

  const customerQuery = useCustomerQuery(enabled ? clientId : null);
  const categoriesQuery = useCustomerCategoriesQuery({ statut: "ACTIF" });
  const sectorsQuery = useSectorsListQuery({ statut: "ACTIF" });
  const paymentTermsQuery = usePaymentTermsQuery({ statut: "ACTIF" });
  const updateMut = useUpdateCustomerMutation();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      type_client: "MORALE",
      raison_sociale: "",
      matricule_fiscal: "",
      registre_rne: "",
      email_facturation: "",
      telephone: "",
      adresse: "",
      categorie_client_id: "",
      niveau_risque: "SOLVABLE",
      secteur_zone_id: "",
      modalite_paiement_id: "",
      encours_autorise_tnd: "0.000",
      exonere_tva: false,
      fodec_exempt: false,
      stamp_duty_exempt: false,
      vat_suspension_cert_number: "",
      vat_suspension_po_ref: "",
      vat_suspension_valid_from: "",
      vat_suspension_valid_until: ""
    }
  });

  React.useEffect(() => {
    const c = customerQuery.data;
    if (!c) return;
    form.reset({
      type_client: c.type_client,
      raison_sociale: c.raison_sociale,
      matricule_fiscal: c.matricule_fiscal,
      registre_rne: c.registre_rne ?? "",
      email_facturation: c.email_facturation,
      telephone: c.telephone,
      adresse: c.adresse,
      categorie_client_id: c.categorie_client_id,
      niveau_risque: c.niveau_risque,
      secteur_zone_id: c.secteur_zone_id,
      modalite_paiement_id: c.modalite_paiement_id ?? "",
      encours_autorise_tnd: c.encours_autorise_tnd,
      exonere_tva: c.exonere_tva,
      fodec_exempt: c.fodec_exempt,
      stamp_duty_exempt: c.stamp_duty_exempt,
      vat_suspension_cert_number: c.vat_suspension_cert_number ?? "",
      vat_suspension_po_ref: c.vat_suspension_po_ref ?? "",
      vat_suspension_valid_from: c.vat_suspension_valid_from ?? "",
      vat_suspension_valid_until: c.vat_suspension_valid_until ?? ""
    });
  }, [customerQuery.data, form]);

  const exonereTva = form.watch("exonere_tva");

  const onSubmit = async (values: ProfileFormValues) => {
    if (!canEdit || !customerQuery.data) return;
    try {
      await updateMut.mutateAsync({
        id: customerQuery.data.id,
        type_client: values.type_client,
        raison_sociale: values.raison_sociale,
        matricule_fiscal: values.matricule_fiscal,
        registre_rne: values.registre_rne || null,
        email_facturation: values.email_facturation,
        telephone: values.telephone,
        adresse: values.adresse,
        categorie_client_id: values.categorie_client_id,
        niveau_risque: values.niveau_risque,
        secteur_zone_id: values.secteur_zone_id,
        modalite_paiement_id: values.modalite_paiement_id || null,
        encours_autorise_tnd: normalizeToMillimes(values.encours_autorise_tnd),
        exonere_tva: values.exonere_tva,
        fodec_exempt: values.fodec_exempt,
        stamp_duty_exempt: values.stamp_duty_exempt,
        vat_suspension_cert_number: values.vat_suspension_cert_number || null,
        vat_suspension_po_ref: values.vat_suspension_po_ref || null,
        vat_suspension_valid_from: values.vat_suspension_valid_from || null,
        vat_suspension_valid_until: values.vat_suspension_valid_until || null,
        version_lock: customerQuery.data.version_lock
      });
      toast.success(t("referentials:customers.messages.updated"));
      onUpdated();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("common:errors.generic");
      toast.error(msg);
    }
  };

  if (customerQuery.isLoading) {
    return (
      <Card className="border-border bg-card">
        <CardContent className="space-y-3 p-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (customerQuery.isError) {
    return (
      <ErrorState
        title={t("common:errors.loadFailed")}
        description={customerQuery.error instanceof Error ? customerQuery.error.message : t("common:errors.generic")}
        onRetry={() => void customerQuery.refetch()}
      />
    );
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base font-semibold">
          {t("referentials:client360.tabs.profile")}
        </CardTitle>
        {canEdit ? <RequiredFieldsLegend /> : null}
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-raison" required>
                {t("referentials:customers.fields.raisonSociale")}
              </Label>
              <Input
                id="p-raison"
                disabled={!canEdit}
                aria-required="true"
                {...form.register("raison_sociale")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-mf" required>
                {t("referentials:customers.fields.matriculeFiscal")}
              </Label>
              <Input
                id="p-mf"
                dir="ltr"
                disabled={!canEdit}
                aria-required="true"
                className="font-mono tabular-nums"
                {...form.register("matricule_fiscal")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-rne">{t("referentials:customers.fields.registreRne")}</Label>
              <Input
                id="p-rne"
                dir="ltr"
                disabled={!canEdit}
                className="font-mono tabular-nums"
                {...form.register("registre_rne")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-cat" required>
                {t("referentials:customers.fields.category")}
              </Label>
              <select
                id="p-cat"
                disabled={!canEdit}
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                {...form.register("categorie_client_id")}
              >
                {(categoriesQuery.data ?? []).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {isAr && cat.libelle_ar ? cat.libelle_ar : cat.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-sector" required>
                {t("referentials:customers.fields.sector")}
              </Label>
              <select
                id="p-sector"
                disabled={!canEdit}
                aria-required="true"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                {...form.register("secteur_zone_id")}
              >
                {(sectorsQuery.data ?? []).map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {isAr && sec.libelle_ar ? sec.libelle_ar : sec.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-term">{t("referentials:customers.fields.paymentTerm")}</Label>
              <select
                id="p-term"
                disabled={!canEdit}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                {...form.register("modalite_paiement_id")}
              >
                <option value="">—</option>
                {(paymentTermsQuery.data ?? []).map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {isAr && pt.libelle_ar ? pt.libelle_ar : pt.libelle_fr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-plafond" required>
                {t("referentials:customers.fields.creditLimit")}
              </Label>
              <Input
                id="p-plafond"
                dir="ltr"
                disabled={!canEdit}
                aria-required="true"
                className="font-mono tabular-nums"
                {...form.register("encours_autorise_tnd")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-email" required>
                {t("referentials:customers.fields.email")}
              </Label>
              <Input
                id="p-email"
                type="email"
                dir="ltr"
                disabled={!canEdit}
                aria-required="true"
                {...form.register("email_facturation")}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="p-phone" required>
                {t("referentials:customers.fields.phone")}
              </Label>
              <Input
                id="p-phone"
                dir="ltr"
                disabled={!canEdit}
                aria-required="true"
                className="tabular-nums"
                {...form.register("telephone")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="p-addr" required>
              {t("referentials:customers.fields.address")}
            </Label>
            <Textarea
              id="p-addr"
              rows={2}
              disabled={!canEdit}
              aria-required="true"
              {...form.register("adresse")}
            />
          </div>

          {/* Fiscal exemptions */}
          <div className="flex flex-wrap gap-6 rounded-md border border-border bg-muted/30 p-3">
            <div className="flex items-center gap-2">
              <Switch
                id="p-exonere-tva"
                disabled={!canEdit}
                checked={exonereTva}
                onCheckedChange={(v) => form.setValue("exonere_tva", v)}
              />
              <Label htmlFor="p-exonere-tva" className="text-xs">
                {t("referentials:customers.fields.vatExempt")}
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="p-fodec"
                disabled={!canEdit}
                checked={form.watch("fodec_exempt")}
                onCheckedChange={(v) => form.setValue("fodec_exempt", v)}
              />
              <Label htmlFor="p-fodec" className="text-xs">
                {t("referentials:customers.fields.fodecExempt")}
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="p-timbre"
                disabled={!canEdit}
                checked={form.watch("stamp_duty_exempt")}
                onCheckedChange={(v) => form.setValue("stamp_duty_exempt", v)}
              />
              <Label htmlFor="p-timbre" className="text-xs">
                {t("referentials:customers.fields.stampDutyExempt")}
              </Label>
            </div>
          </div>

          {exonereTva ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="p-cert" required={exonereTva}>
                  {t("referentials:customers.fields.vatSuspensionCert")}
                </Label>
                <Input
                  id="p-cert"
                  dir="ltr"
                  disabled={!canEdit}
                  aria-required={exonereTva}
                  {...form.register("vat_suspension_cert_number")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-po">{t("referentials:customers.fields.vatSuspensionPo")}</Label>
                <Input
                  id="p-po"
                  dir="ltr"
                  disabled={!canEdit}
                  {...form.register("vat_suspension_po_ref")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-from">{t("referentials:customers.fields.vatSuspensionFrom")}</Label>
                <Input
                  id="p-from"
                  type="date"
                  disabled={!canEdit}
                  {...form.register("vat_suspension_valid_from")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-until" required={exonereTva}>
                  {t("referentials:customers.fields.vatSuspensionUntil")}
                </Label>
                <Input
                  id="p-until"
                  type="date"
                  disabled={!canEdit}
                  aria-required={exonereTva}
                  {...form.register("vat_suspension_valid_until")}
                />
              </div>
            </div>
          ) : null}

          {canEdit ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={updateMut.isPending}>
                <Save className="me-1.5 h-4 w-4" aria-hidden="true" />
                {t("common:actions.save")}
              </Button>
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
