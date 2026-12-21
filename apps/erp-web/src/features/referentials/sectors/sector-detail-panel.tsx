import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AlertCircle, Lock, MapPin, Power, Save, X } from "lucide-react";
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
  CardFooter,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Separator,
  Textarea
} from "@repo/ui";
import { RequiredFieldsLegend } from "../../../components/required-fields-legend.js";
import { apiRequest } from "../../../lib/api-client.js";
import type { PaginatedUsersResponse } from "../../../lib/types.js";
import { usePermissions } from "../../auth/use-permissions.js";
import {
  SECTOR_ENTITY_TYPES,
  TUNISIAN_GOVERNORATES,
  getSuggestedChildType,
  type SectorEntityType
} from "./constants.js";
import type {
  CreateSectorPayload,
  SectorZoneDto,
  UpdateSectorPayload
} from "./hooks.js";

export type SectorPanelMode =
  | { kind: "empty" }
  | { kind: "create"; parent: SectorZoneDto | null }
  | { kind: "edit"; sector: SectorZoneDto };

interface SectorDetailPanelProps {
  mode: SectorPanelMode;
  allSectors: SectorZoneDto[];
  canManage: boolean;
  isSubmitting: boolean;
  isUpdatingStatus: boolean;
  apiErrorMessage: string | null;
  onCreate: (payload: CreateSectorPayload) => Promise<void>;
  onUpdate: (payload: UpdateSectorPayload) => Promise<void>;
  onToggleStatus: (sector: SectorZoneDto) => Promise<void>;
  onCancel: () => void;
}

function collectDescendantIds(
  rootId: string,
  allSectors: SectorZoneDto[]
): Set<string> {
  const excluded = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const s of allSectors) {
      if (s.parent_id && excluded.has(s.parent_id) && !excluded.has(s.id)) {
        excluded.add(s.id);
        added = true;
      }
    }
  }
  return excluded;
}

export function SectorDetailPanel({
  mode,
  allSectors,
  canManage,
  isSubmitting,
  isUpdatingStatus,
  apiErrorMessage,
  onCreate,
  onUpdate,
  onToggleStatus,
  onCancel
}: SectorDetailPanelProps) {
  const { t, i18n } = useTranslation(["referentials", "common", "errors"]);
  const isArabic = i18n.language === "ar";
  const { hasPermission } = usePermissions();
  const canListUsers = hasPermission("users:manage");

  const usersQuery = useQuery({
    queryKey: ["users", { page: 1, limit: 100, search: "" }],
    queryFn: () => apiRequest<PaginatedUsersResponse>("/api/users?page=1&limit=100"),
    enabled: canListUsers
  });
  const usersList = canListUsers ? (usersQuery.data?.data ?? []) : [];

  const [code, setCode] = React.useState("");
  const [typeEntite, setTypeEntite] = React.useState<SectorEntityType>("DIRECTION_REGIONALE");
  const [libelleFr, setLibelleFr] = React.useState("");
  const [libelleAr, setLibelleAr] = React.useState("");
  const [gouvernorat, setGouvernorat] = React.useState("Tunis");
  const [parentId, setParentId] = React.useState<string>("");
  const [responsableUserId, setResponsableUserId] = React.useState<string>("");
  const [description, setDescription] = React.useState("");
  const [statusDialogOpen, setStatusDialogOpen] = React.useState(false);

  React.useEffect(() => {
    if (mode.kind === "create") {
      setCode("");
      setTypeEntite(
        mode.parent ? getSuggestedChildType(mode.parent.type_entite) : "DIRECTION_CENTRALE"
      );
      setLibelleFr("");
      setLibelleAr("");
      setGouvernorat(mode.parent?.gouvernorat ?? "Tunis");
      setParentId(mode.parent?.id ?? "");
      setResponsableUserId("");
      setDescription("");
    } else if (mode.kind === "edit") {
      const s = mode.sector;
      setCode(s.code);
      setTypeEntite(s.type_entite);
      setLibelleFr(s.libelle_fr);
      setLibelleAr(s.libelle_ar ?? "");
      setGouvernorat(s.gouvernorat);
      setParentId(s.parent_id ?? "");
      setResponsableUserId(s.responsable_user_id ?? "");
      setDescription(s.description ?? "");
    }
  }, [mode]);

  const parentOptions = React.useMemo(() => {
    if (mode.kind === "edit") {
      const excluded = collectDescendantIds(mode.sector.id, allSectors);
      return allSectors.filter((s) => !excluded.has(s.id));
    }
    return allSectors;
  }, [mode, allSectors]);

  if (mode.kind === "empty") {
    return (
      <Card className="flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <MapPin className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-foreground">
          {t("referentials:sectors.selectPromptTitle")}
        </h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          {t("referentials:sectors.selectPromptDescription")}
        </p>
      </Card>
    );
  }

  const isEdit = mode.kind === "edit";
  const currentSector = isEdit ? mode.sector : null;
  const isCodeLocked = isEdit && Boolean(currentSector?.is_code_immutable);
  const isReadOnly = !canManage;

  const panelTitle =
    mode.kind === "create"
      ? mode.parent
        ? t("referentials:sectors.createChildTitle", { code: mode.parent.code })
        : t("referentials:sectors.createRootTitle")
      : t("referentials:sectors.editTitle", { code: mode.sector.code });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isReadOnly) return;

    const trimmedResponsable = responsableUserId.trim();
    const nextParentId = parentId.trim() ? parentId.trim() : null;
    const nextResponsableId = trimmedResponsable ? trimmedResponsable : null;

    if (mode.kind === "create") {
      await onCreate({
        code: code.trim(),
        type_entite: typeEntite,
        libelle_fr: libelleFr.trim(),
        libelle_ar: libelleAr.trim() ? libelleAr.trim() : null,
        gouvernorat,
        parent_id: nextParentId,
        responsable_user_id: nextResponsableId,
        description: description.trim() ? description.trim() : null
      });
    } else {
      await onUpdate({
        id: mode.sector.id,
        ...(!isCodeLocked ? { code: code.trim() } : {}),
        type_entite: typeEntite,
        libelle_fr: libelleFr.trim(),
        libelle_ar: libelleAr.trim() ? libelleAr.trim() : null,
        gouvernorat,
        parent_id: nextParentId,
        responsable_user_id: nextResponsableId,
        description: description.trim() ? description.trim() : null,
        version_lock: mode.sector.version_lock
      });
    }
  };

  const selectClassName =
    "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base">{panelTitle}</CardTitle>
            {isReadOnly && (
              <CardDescription>{t("referentials:sectors.readOnlyNotice")}</CardDescription>
            )}
          </div>
          {currentSector && (
            <Badge variant={currentSector.statut === "ACTIF" ? "success" : "secondary"}>
              {t(`referentials:sectors.status.${currentSector.statut}`)}
            </Badge>
          )}
        </div>
      </CardHeader>

      <Separator />

      <form onSubmit={(e) => void handleSubmit(e)}>
        <CardContent className="space-y-4 pt-5">
          {apiErrorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{apiErrorMessage}</span>
            </div>
          )}

          {/* Code & Type */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sector-code" className="flex items-center gap-1.5" required>
                <span>{t("referentials:sectors.fields.code")}</span>
                {isCodeLocked && <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
              </Label>
              <Input
                id="sector-code"
                dir="ltr"
                className="font-mono uppercase tabular-nums"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t("referentials:sectors.fields.codePlaceholder")}
                aria-required="true"
                required
                minLength={2}
                maxLength={20}
                disabled={isReadOnly || isCodeLocked}
              />
              {isCodeLocked && (
                <p className="text-xs text-muted-foreground">
                  {t("referentials:sectors.codeImmutableHint")}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sector-type" required>
                {t("referentials:sectors.fields.typeEntite")}
              </Label>
              <select
                id="sector-type"
                value={typeEntite}
                onChange={(e) => setTypeEntite(e.target.value as SectorEntityType)}
                disabled={isReadOnly}
                aria-required="true"
                required
                className={selectClassName}
              >
                {SECTOR_ENTITY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`referentials:sectors.types.${type}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Libellé FR & Libellé AR */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sector-libelle-fr" required>
                {t("referentials:sectors.fields.libelleFr")}
              </Label>
              <Input
                id="sector-libelle-fr"
                dir="ltr"
                value={libelleFr}
                onChange={(e) => setLibelleFr(e.target.value)}
                placeholder={t("referentials:sectors.fields.libelleFrPlaceholder")}
                aria-required="true"
                required
                minLength={3}
                maxLength={120}
                disabled={isReadOnly}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sector-libelle-ar">
                {t("referentials:sectors.fields.libelleAr")}
              </Label>
              <Input
                id="sector-libelle-ar"
                dir="rtl"
                value={libelleAr}
                onChange={(e) => setLibelleAr(e.target.value)}
                placeholder={t("referentials:sectors.fields.libelleArPlaceholder")}
                maxLength={120}
                disabled={isReadOnly}
              />
            </div>
          </div>

          {/* Gouvernorat & Parent */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sector-gouvernorat" required>
                {t("referentials:sectors.fields.gouvernorat")}
              </Label>
              <select
                id="sector-gouvernorat"
                value={gouvernorat}
                onChange={(e) => setGouvernorat(e.target.value)}
                disabled={isReadOnly}
                aria-required="true"
                required
                className={selectClassName}
              >
                {TUNISIAN_GOVERNORATES.map((gov) => (
                  <option key={gov.value} value={gov.value}>
                    {isArabic ? gov.labelAr : gov.labelFr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sector-parent">
                {t("referentials:sectors.fields.parentId")}
              </Label>
              <select
                id="sector-parent"
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                disabled={isReadOnly}
                className={selectClassName}
              >
                <option value="">{t("referentials:sectors.noParentOption")}</option>
                {parentOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.code} — {isArabic && option.libelle_ar ? option.libelle_ar : option.libelle_fr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Responsable */}
          <div className="space-y-1.5">
            <Label htmlFor="sector-responsable">
              {t("referentials:sectors.fields.responsableUserId")}
            </Label>
            {canListUsers && usersList.length > 0 ? (
              <select
                id="sector-responsable"
                value={responsableUserId}
                onChange={(e) => setResponsableUserId(e.target.value)}
                disabled={isReadOnly}
                className={selectClassName}
              >
                <option value="">{t("referentials:sectors.noResponsableOption")}</option>
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.first_name} {u.last_name} ({u.email})
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id="sector-responsable"
                dir="ltr"
                className="font-mono text-xs"
                value={responsableUserId}
                onChange={(e) => setResponsableUserId(e.target.value)}
                placeholder={t("referentials:sectors.fields.responsableUuidPlaceholder")}
                disabled={isReadOnly}
              />
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="sector-description">
              {t("referentials:sectors.fields.description")}
            </Label>
            <Textarea
              id="sector-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("referentials:sectors.fields.descriptionPlaceholder")}
              maxLength={2000}
              disabled={isReadOnly}
            />
          </div>

          <RequiredFieldsLegend />
        </CardContent>

        <Separator />

        <CardFooter className="flex flex-wrap items-center justify-between gap-2 pt-4">
          <div className="flex items-center gap-2">
            {canManage && currentSector && (
              <Button
                type="button"
                variant={currentSector.statut === "ACTIF" ? "outline" : "secondary"}
                onClick={() => setStatusDialogOpen(true)}
                disabled={isUpdatingStatus || isSubmitting}
              >
                <Power className="me-1.5 h-4 w-4" />
                <span>
                  {currentSector.statut === "ACTIF"
                    ? t("referentials:sectors.actions.deactivate")
                    : t("referentials:sectors.actions.activate")}
                </span>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              <X className="me-1.5 h-4 w-4" />
              <span>{t("referentials:sectors.actions.cancel")}</span>
            </Button>

            {canManage && (
              <Button type="submit" disabled={isSubmitting}>
                <Save className="me-1.5 h-4 w-4" />
                <span>
                  {isSubmitting
                    ? t("common:actions.saving")
                    : t("referentials:sectors.actions.save")}
                </span>
              </Button>
            )}
          </div>
        </CardFooter>
      </form>

      {/* Confirmation dialog for Activate / Deactivate */}
      {currentSector && (
        <AlertDialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {currentSector.statut === "ACTIF"
                  ? t("referentials:sectors.statusDialog.deactivateTitle")
                  : t("referentials:sectors.statusDialog.activateTitle")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {currentSector.statut === "ACTIF"
                  ? t("referentials:sectors.statusDialog.deactivateDescription", {
                      code: currentSector.code
                    })
                  : t("referentials:sectors.statusDialog.activateDescription", {
                      code: currentSector.code
                    })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  setStatusDialogOpen(false);
                  void onToggleStatus(currentSector);
                }}
              >
                {t("referentials:sectors.statusDialog.confirm")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Card>
  );
}
