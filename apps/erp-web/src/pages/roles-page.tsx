import * as React from "react";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, Pencil, Plus, Shield, Trash2 } from "lucide-react";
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
  AlertDialogTrigger,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Separator,
  Skeleton,
  Textarea,
  cn
} from "@repo/ui";
import { EmptyState, ErrorState } from "../components/page-states.js";
import { RequiredFieldsLegend } from "../components/required-fields-legend.js";
import {
  useCreateRoleMutation,
  useDeleteRoleMutation,
  usePermissionsCatalogQuery,
  useRolesQuery,
  useUpdateRoleMutation,
  useUpdateRolePermissionsMutation
} from "../features/roles/hooks.js";
import { getApiErrorTranslationKey } from "../lib/api-client.js";
import type { RoleDto } from "../lib/types.js";

const roleSchema = z.object({
  name: z.string().min(2, "errors:validation.minLength"),
  description: z.string().max(500).optional()
});

type RoleFormValues = z.infer<typeof roleSchema>;

export function RolesPage() {
  const { t } = useTranslation(["auth", "common", "errors"]);
  const rolesQuery = useRolesQuery(true);
  const catalogQuery = usePermissionsCatalogQuery(true);

  const createRoleMutation = useCreateRoleMutation();
  const updateRoleMutation = useUpdateRoleMutation();
  const updatePermsMutation = useUpdateRolePermissionsMutation();
  const deleteRoleMutation = useDeleteRoleMutation();

  const [selectedRoleId, setSelectedRoleId] = React.useState<string | null>(null);
  const [draftPermissions, setDraftPermissions] = React.useState<Set<string>>(new Set());
  const [roleDialogOpen, setRoleDialogOpen] = React.useState(false);
  const [editingRole, setEditingRole] = React.useState<RoleDto | null>(null);

  const roles = React.useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const selectedRole = React.useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  React.useEffect(() => {
    if (selectedRole) {
      setSelectedRoleId(selectedRole.id);
      setDraftPermissions(new Set(selectedRole.permissions));
    }
  }, [selectedRole]);

  const roleForm = useForm<RoleFormValues>({
    resolver: zodResolver(roleSchema),
    defaultValues: { name: "", description: "" }
  });

  const openCreateDialog = () => {
    setEditingRole(null);
    roleForm.reset({ name: "", description: "" });
    setRoleDialogOpen(true);
  };

  const openEditDialog = (role: RoleDto) => {
    setEditingRole(role);
    roleForm.reset({ name: role.name, description: role.description ?? "" });
    setRoleDialogOpen(true);
  };

  const onSubmitRoleDialog = async (values: RoleFormValues) => {
    try {
      if (editingRole) {
        await updateRoleMutation.mutateAsync({
          id: editingRole.id,
          name: values.name.trim(),
          description: values.description?.trim() ? values.description.trim() : null
        });
        toast.success(t("auth:roles.toasts.updated"));
      } else {
        const created = await createRoleMutation.mutateAsync({
          name: values.name.trim(),
          description: values.description?.trim() ? values.description.trim() : null,
          permission_codes: []
        });
        setSelectedRoleId(created.id);
        toast.success(t("auth:roles.toasts.created"));
      }
      setRoleDialogOpen(false);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const onDeleteRole = async (role: RoleDto) => {
    try {
      await deleteRoleMutation.mutateAsync(role.id);
      if (selectedRoleId === role.id) {
        setSelectedRoleId(null);
      }
      toast.success(t("auth:roles.toasts.deleted"));
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const togglePermission = (code: string, checked: boolean) => {
    setDraftPermissions((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(code);
      } else {
        next.delete(code);
      }
      return next;
    });
  };

  const onSaveMatrix = async () => {
    if (!selectedRole) return;
    try {
      await updatePermsMutation.mutateAsync({
        id: selectedRole.id,
        permission_codes: Array.from(draftPermissions)
      });
      toast.success(t("auth:roles.toasts.permissionsSaved"));
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const isLoading = rolesQuery.isLoading || catalogQuery.isLoading;
  const isError = rolesQuery.isError || catalogQuery.isError;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("auth:roles.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("auth:roles.subtitle")}</p>
        </div>

        <Button type="button" onClick={openCreateDialog}>
          <Plus className="me-2 h-4 w-4" />
          <span>{t("auth:roles.newRole")}</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-72 lg:col-span-4" />
          <Skeleton className="h-96 lg:col-span-8" />
        </div>
      ) : isError ? (
        <ErrorState
          onRetry={() => {
            void rolesQuery.refetch();
            void catalogQuery.refetch();
          }}
        />
      ) : roles.length === 0 ? (
        <EmptyState
          title={t("auth:roles.emptyTitle")}
          description={t("auth:roles.emptyDescription")}
          action={
            <Button type="button" size="sm" onClick={openCreateDialog}>
              <Plus className="me-2 h-4 w-4" />
              <span>{t("auth:roles.newRole")}</span>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Roles List */}
          <Card className="lg:col-span-4">
            <CardContent className="space-y-2 p-3">
              {roles.map((role) => {
                const isSelected = selectedRole?.id === role.id;
                return (
                  <div
                    key={role.id}
                    className={cn(
                      "flex items-start justify-between gap-2 rounded-md border p-3 transition-colors",
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/50"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedRoleId(role.id)}
                      className="min-w-0 flex-1 text-start"
                    >
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-foreground">
                          {role.name}
                        </span>
                        {role.is_system && (
                          <Badge variant="info" className="shrink-0">
                            <Lock className="me-1 h-3 w-3" />
                            <span>{t("auth:roles.systemBadge")}</span>
                          </Badge>
                        )}
                      </div>
                      {role.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {role.description}
                        </p>
                      )}
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {t("auth:roles.usersCount", { count: role.user_count })}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditDialog(role)}
                        aria-label={t("auth:roles.editRole")}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>

                      {role.is_system ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled
                          aria-label={t("auth:roles.deleteRole")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              aria-label={t("auth:roles.deleteRole")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                {t("auth:roles.deleteConfirmTitle", { name: role.name })}
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                {t("auth:roles.deleteConfirmDescription")}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
                              <AlertDialogAction onClick={() => void onDeleteRole(role)}>
                                {t("common:actions.delete")}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Interactive Permissions Matrix */}
          <Card className="lg:col-span-8">
            {selectedRole ? (
              <>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-primary" />
                      <CardTitle className="text-lg font-medium">{selectedRole.name}</CardTitle>
                      {selectedRole.is_system && (
                        <Badge variant="info">{t("auth:roles.systemBadge")}</Badge>
                      )}
                    </div>
                    {selectedRole.is_system && (
                      <CardDescription>{t("auth:roles.systemRoleLockNote")}</CardDescription>
                    )}
                  </div>

                  <Button
                    type="button"
                    onClick={() => void onSaveMatrix()}
                    disabled={updatePermsMutation.isPending}
                  >
                    {updatePermsMutation.isPending
                      ? t("common:actions.saving")
                      : t("auth:roles.saveMatrix")}
                  </Button>
                </CardHeader>

                <CardContent className="space-y-6">
                  {(catalogQuery.data?.modules ?? []).map((group) => (
                    <div
                      key={group.module}
                      className="space-y-4 rounded-lg border border-border p-4"
                    >
                      <h2 className="text-sm font-semibold text-foreground">
                        {t(`auth:roles.modules.${group.module}`, { defaultValue: group.module })}
                      </h2>

                      {group.menus.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            {t("auth:roles.menuPermissions")}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {group.menus.map((perm) => {
                              const checked = draftPermissions.has(perm.code);
                              return (
                                <label
                                  key={perm.id}
                                  className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm"
                                >
                                  <Checkbox
                                    checked={checked}
                                    onCheckedChange={(next) =>
                                      togglePermission(perm.code, Boolean(next))
                                    }
                                  />
                                  <span className="flex-1 text-start">
                                    {t(`auth:${perm.label_key}`)}
                                  </span>
                                  <Badge variant="info" className="text-[10px]">
                                    {t("auth:roles.typeMenu")}
                                  </Badge>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {group.menus.length > 0 && group.actions.length > 0 && <Separator />}

                      {group.actions.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            {t("auth:roles.actionPermissions")}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {group.actions.map((perm) => {
                              const locked =
                                selectedRole.is_system && perm.code === "roles:manage";
                              const checked = locked || draftPermissions.has(perm.code);
                              return (
                                <label
                                  key={perm.id}
                                  className={cn(
                                    "flex items-center gap-2.5 rounded-md border border-border px-3 py-2 text-sm",
                                    locked ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                                  )}
                                >
                                  <Checkbox
                                    checked={checked}
                                    disabled={locked}
                                    onCheckedChange={(next) =>
                                      togglePermission(perm.code, Boolean(next))
                                    }
                                  />
                                  <span className="flex-1 text-start">
                                    {t(`auth:${perm.label_key}`)}
                                  </span>
                                  <Badge variant="secondary" className="text-[10px]">
                                    {t("auth:roles.typeAction")}
                                  </Badge>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </>
            ) : (
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                {t("auth:roles.selectRolePrompt")}
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {/* Create / Edit Role Dialog */}
      <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
        <DialogContent closeLabel={t("common:actions.close")}>
          <DialogHeader>
            <DialogTitle>
              {editingRole ? t("auth:roles.editRole") : t("auth:roles.newRole")}
            </DialogTitle>
            <DialogDescription>{t("auth:roles.subtitle")}</DialogDescription>
          </DialogHeader>

          <form
            onSubmit={roleForm.handleSubmit(onSubmitRoleDialog)}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor="role-name" required>
                {t("auth:roles.fields.name")}
              </Label>
              <Input
                id="role-name"
                placeholder={t("auth:roles.fields.namePlaceholder")}
                aria-required="true"
                aria-invalid={Boolean(roleForm.formState.errors.name)}
                {...roleForm.register("name")}
              />
              {roleForm.formState.errors.name?.message && (
                <p className="text-xs text-destructive">
                  {t(roleForm.formState.errors.name.message, { min: 2 })}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="role-description">{t("auth:roles.fields.description")}</Label>
              <Textarea
                id="role-description"
                placeholder={t("auth:roles.fields.descriptionPlaceholder")}
                {...roleForm.register("description")}
              />
            </div>

            <RequiredFieldsLegend />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRoleDialogOpen(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={createRoleMutation.isPending || updateRoleMutation.isPending}
              >
                {createRoleMutation.isPending || updateRoleMutation.isPending
                  ? t("common:actions.saving")
                  : editingRole
                    ? t("common:actions.save")
                    : t("common:actions.create")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
