import * as React from "react";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef
} from "@tanstack/react-table";
import { Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  Input,
  Label,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@repo/ui";
import { EmptyState, ErrorState } from "../components/page-states.js";
import { RequiredFieldsLegend } from "../components/required-fields-legend.js";
import { Can } from "../features/auth/can.js";
import { useRolesQuery } from "../features/roles/hooks.js";
import {
  useCreateUserMutation,
  useUpdateUserMutation,
  useUpdateUserRolesMutation,
  useUsersQuery
} from "../features/users/hooks.js";
import { getApiErrorTranslationKey } from "../lib/api-client.js";
import type { UserDto } from "../lib/types.js";

const createUserSchema = z.object({
  email: z.string().email("errors:validation.email"),
  password: z.string().min(8, "errors:validation.minLength"),
  first_name: z.string().min(1, "errors:validation.required"),
  last_name: z.string().min(1, "errors:validation.required"),
  preferred_language: z.enum(["fr", "ar"]),
  role_ids: z.array(z.string().uuid()).min(1, "errors:validation.minOneRole")
});

type CreateUserValues = z.infer<typeof createUserSchema>;

const editUserSchema = z.object({
  first_name: z.string().min(1, "errors:validation.required"),
  last_name: z.string().min(1, "errors:validation.required"),
  preferred_language: z.enum(["fr", "ar"]),
  is_active: z.boolean(),
  role_ids: z.array(z.string().uuid()).min(1, "errors:validation.minOneRole")
});

type EditUserValues = z.infer<typeof editUserSchema>;

export function UsersPage() {
  const { t } = useTranslation(["auth", "common", "errors"]);
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState("");
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<UserDto | null>(null);

  const usersQuery = useUsersQuery({ page, limit: 20, search });
  const rolesQuery = useRolesQuery(true);
  const createUserMutation = useCreateUserMutation();
  const updateUserMutation = useUpdateUserMutation();
  const updateUserRolesMutation = useUpdateUserRolesMutation();

  const createForm = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      email: "",
      password: "",
      first_name: "",
      last_name: "",
      preferred_language: "fr",
      role_ids: []
    }
  });

  const editForm = useForm<EditUserValues>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      preferred_language: "fr",
      is_active: true,
      role_ids: []
    }
  });

  const openCreateSheet = () => {
    setEditingUser(null);
    createForm.reset({
      email: "",
      password: "",
      first_name: "",
      last_name: "",
      preferred_language: "fr",
      role_ids: []
    });
    setSheetOpen(true);
  };

  const openEditSheet = React.useCallback(
    (user: UserDto) => {
      setEditingUser(user);
      editForm.reset({
        first_name: user.first_name,
        last_name: user.last_name,
        preferred_language: user.preferred_language,
        is_active: user.is_active,
        role_ids: user.roles.map((r) => r.id)
      });
      setSheetOpen(true);
    },
    [editForm]
  );

  const columns = React.useMemo<ColumnDef<UserDto>[]>(
    () => [
      {
        id: "name",
        header: () => t("auth:users.columns.name"),
        cell: ({ row }) => (
          <span className="font-medium text-foreground">
            {row.original.first_name} {row.original.last_name}
          </span>
        )
      },
      {
        accessorKey: "email",
        header: () => t("auth:users.columns.email"),
        cell: ({ row }) => (
          <span dir="ltr" className="text-muted-foreground">
            {row.original.email}
          </span>
        )
      },
      {
        id: "roles",
        header: () => t("auth:users.columns.roles"),
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1.5">
            {row.original.roles.map((role) => (
              <Badge key={role.id} variant={role.is_system ? "info" : "secondary"}>
                {role.name}
              </Badge>
            ))}
          </div>
        )
      },
      {
        accessorKey: "is_active",
        header: () => t("auth:users.columns.status"),
        cell: ({ row }) => (
          <Badge variant={row.original.is_active ? "success" : "secondary"}>
            {row.original.is_active
              ? t("auth:users.status.active")
              : t("auth:users.status.inactive")}
          </Badge>
        )
      },
      {
        id: "actions",
        header: () => <span className="sr-only">{t("auth:users.columns.actions")}</span>,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => openEditSheet(row.original)}
              aria-label={t("common:actions.edit")}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          </div>
        )
      }
    ],
    [t, openEditSheet]
  );

  const table = useReactTable({
    data: usersQuery.data?.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel()
  });

  const onCreateSubmit = async (values: CreateUserValues) => {
    try {
      await createUserMutation.mutateAsync(values);
      toast.success(t("auth:users.toasts.created"));
      setSheetOpen(false);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const onEditSubmit = async (values: EditUserValues) => {
    if (!editingUser) return;
    try {
      await updateUserMutation.mutateAsync({
        id: editingUser.id,
        first_name: values.first_name,
        last_name: values.last_name,
        preferred_language: values.preferred_language,
        is_active: values.is_active
      });
      await updateUserRolesMutation.mutateAsync({
        id: editingUser.id,
        role_ids: values.role_ids
      });
      toast.success(t("auth:users.toasts.updated"));
      setSheetOpen(false);
    } catch (error) {
      toast.error(t(getApiErrorTranslationKey(error)));
    }
  };

  const meta = usersQuery.data?.meta;
  const totalPages = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-start">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t("auth:users.title")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("auth:users.subtitle")}</p>
        </div>

        <Can permission="users:manage">
          <Button type="button" onClick={openCreateSheet}>
            <Plus className="me-2 h-4 w-4" />
            <span>{t("auth:users.newUser")}</span>
          </Button>
        </Can>
      </div>

      {/* Search bar */}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder={t("common:actions.search")}
          className="ps-9"
        />
      </div>

      {/* Table with 4 states */}
      {usersQuery.isLoading ? (
        <Card>
          <CardContent className="space-y-3 p-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      ) : usersQuery.isError ? (
        <ErrorState onRetry={() => void usersQuery.refetch()} />
      ) : (usersQuery.data?.data.length ?? 0) === 0 ? (
        <EmptyState
          title={t("auth:users.emptyTitle")}
          description={t("auth:users.emptyDescription")}
          action={
            <Can permission="users:manage">
              <Button type="button" size="sm" onClick={openCreateSheet}>
                <Plus className="me-2 h-4 w-4" />
                <span>{t("auth:users.newUser")}</span>
              </Button>
            </Can>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <TableHead key={header.id}>
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {meta && (
              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  {t("common:states.pagination", {
                    page: meta.page,
                    totalPages,
                    total: meta.total
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    {t("common:actions.previous")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    {t("common:actions.next")}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create / Edit Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="end" closeLabel={t("common:actions.close")} className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>
              {editingUser ? t("auth:users.editUser") : t("auth:users.newUser")}
            </SheetTitle>
            <SheetDescription>
              {editingUser
                ? t("auth:users.editDescription")
                : t("auth:users.createDescription")}
            </SheetDescription>
          </SheetHeader>

          {!editingUser ? (
            <form
              onSubmit={createForm.handleSubmit(onCreateSubmit)}
              className="mt-6 space-y-4"
              noValidate
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="create-first-name" required>
                    {t("auth:users.fields.firstName")}
                  </Label>
                  <Input
                    id="create-first-name"
                    aria-required="true"
                    aria-invalid={Boolean(createForm.formState.errors.first_name)}
                    {...createForm.register("first_name")}
                  />
                  {createForm.formState.errors.first_name?.message && (
                    <p className="text-xs text-destructive">
                      {t(createForm.formState.errors.first_name.message)}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="create-last-name" required>
                    {t("auth:users.fields.lastName")}
                  </Label>
                  <Input
                    id="create-last-name"
                    aria-required="true"
                    aria-invalid={Boolean(createForm.formState.errors.last_name)}
                    {...createForm.register("last_name")}
                  />
                  {createForm.formState.errors.last_name?.message && (
                    <p className="text-xs text-destructive">
                      {t(createForm.formState.errors.last_name.message)}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-email" required>
                  {t("auth:users.fields.email")}
                </Label>
                <Input
                  id="create-email"
                  type="email"
                  dir="ltr"
                  aria-required="true"
                  aria-invalid={Boolean(createForm.formState.errors.email)}
                  {...createForm.register("email")}
                />
                {createForm.formState.errors.email?.message && (
                  <p className="text-xs text-destructive">
                    {t(createForm.formState.errors.email.message)}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-password" required>
                  {t("auth:users.fields.password")}
                </Label>
                <Input
                  id="create-password"
                  type="password"
                  dir="ltr"
                  aria-required="true"
                  aria-invalid={Boolean(createForm.formState.errors.password)}
                  {...createForm.register("password")}
                />
                {createForm.formState.errors.password?.message && (
                  <p className="text-xs text-destructive">
                    {t(createForm.formState.errors.password.message, { min: 8 })}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label required>{t("auth:users.fields.roles")}</Label>
                <Controller
                  control={createForm.control}
                  name="role_ids"
                  render={({ field }) => (
                    <div
                      role="group"
                      aria-required="true"
                      className="space-y-2 rounded-md border border-border p-3"
                    >
                      {(rolesQuery.data ?? []).map((role) => {
                        const checked = field.value.includes(role.id);
                        return (
                          <label
                            key={role.id}
                            className="flex cursor-pointer items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(next) => {
                                if (next) {
                                  field.onChange([...field.value, role.id]);
                                } else {
                                  field.onChange(field.value.filter((id) => id !== role.id));
                                }
                              }}
                            />
                            <span>{role.name}</span>
                            {role.is_system && (
                              <Badge variant="info" className="ms-auto">
                                {t("auth:roles.systemBadge")}
                              </Badge>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                />
                {createForm.formState.errors.role_ids?.message && (
                  <p className="text-xs text-destructive">
                    {t(createForm.formState.errors.role_ids.message)}
                  </p>
                )}
              </div>

              <RequiredFieldsLegend />

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                  {t("common:actions.cancel")}
                </Button>
                <Button type="submit" disabled={createUserMutation.isPending}>
                  {createUserMutation.isPending
                    ? t("common:actions.saving")
                    : t("common:actions.create")}
                </Button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={editForm.handleSubmit(onEditSubmit)}
              className="mt-6 space-y-4"
              noValidate
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-first-name" required>
                    {t("auth:users.fields.firstName")}
                  </Label>
                  <Input
                    id="edit-first-name"
                    aria-required="true"
                    aria-invalid={Boolean(editForm.formState.errors.first_name)}
                    {...editForm.register("first_name")}
                  />
                  {editForm.formState.errors.first_name?.message && (
                    <p className="text-xs text-destructive">
                      {t(editForm.formState.errors.first_name.message)}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-last-name" required>
                    {t("auth:users.fields.lastName")}
                  </Label>
                  <Input
                    id="edit-last-name"
                    aria-required="true"
                    aria-invalid={Boolean(editForm.formState.errors.last_name)}
                    {...editForm.register("last_name")}
                  />
                  {editForm.formState.errors.last_name?.message && (
                    <p className="text-xs text-destructive">
                      {t(editForm.formState.errors.last_name.message)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <Label htmlFor="edit-is-active" className="cursor-pointer">
                  {t("auth:users.fields.isActive")}
                </Label>
                <Controller
                  control={editForm.control}
                  name="is_active"
                  render={({ field }) => (
                    <Switch
                      id="edit-is-active"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
              </div>

              <div className="space-y-2">
                <Label required>{t("auth:users.fields.roles")}</Label>
                <Controller
                  control={editForm.control}
                  name="role_ids"
                  render={({ field }) => (
                    <div
                      role="group"
                      aria-required="true"
                      className="space-y-2 rounded-md border border-border p-3"
                    >
                      {(rolesQuery.data ?? []).map((role) => {
                        const checked = field.value.includes(role.id);
                        return (
                          <label
                            key={role.id}
                            className="flex cursor-pointer items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(next) => {
                                if (next) {
                                  field.onChange([...field.value, role.id]);
                                } else {
                                  field.onChange(field.value.filter((id) => id !== role.id));
                                }
                              }}
                            />
                            <span>{role.name}</span>
                            {role.is_system && (
                              <Badge variant="info" className="ms-auto">
                                {t("auth:roles.systemBadge")}
                              </Badge>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                />
                {editForm.formState.errors.role_ids?.message && (
                  <p className="text-xs text-destructive">
                    {t(editForm.formState.errors.role_ids.message)}
                  </p>
                )}
              </div>

              <RequiredFieldsLegend />

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                  {t("common:actions.cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={updateUserMutation.isPending || updateUserRolesMutation.isPending}
                >
                  {updateUserMutation.isPending || updateUserRolesMutation.isPending
                    ? t("common:actions.saving")
                    : t("common:actions.save")}
                </Button>
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
