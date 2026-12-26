import * as React from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@repo/ui";
import {
  useSupplierQuery,
  useSuppliersQuery
} from "../features/inventory/hooks.js";
import type { Supplier } from "../features/inventory/types.js";
import type { ActiveStatus } from "../features/referentials/types.js";
import { SearchableCombobox } from "./searchable-combobox.js";

export interface SupplierComboboxProps {
  value: string;
  onChange: (supplierId: string, supplier: Supplier | null) => void;
  suppliers?: readonly Supplier[] | undefined;
  fallbackSupplier?: Supplier | null | undefined;
  statut?: ActiveStatus | undefined;
  allowClear?: boolean | undefined;
  clearLabel?: string | undefined;
  placeholder?: string | undefined;
  searchPlaceholder?: string | undefined;
  emptyLabel?: string | undefined;
  disabled?: boolean | undefined;
  error?: boolean | undefined;
  id?: string | undefined;
  ariaRequired?: boolean | undefined;
  ariaLabel?: string | undefined;
  className?: string | undefined;
  triggerClassName?: string | undefined;
  triggerRef?: React.Ref<HTMLButtonElement> | undefined;
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function SupplierCombobox({
  value,
  onChange,
  suppliers: providedSuppliers,
  fallbackSupplier,
  statut,
  allowClear = false,
  clearLabel,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  disabled = false,
  error = false,
  id,
  ariaRequired,
  ariaLabel,
  className,
  triggerClassName,
  triggerRef
}: SupplierComboboxProps) {
  const { t } = useTranslation("common");
  const isLocalMode = providedSuppliers !== undefined;

  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [cachedSelected, setCachedSelected] = React.useState<Supplier | null>(null);

  const suppliersQuery = useSuppliersQuery(
    {
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(statut ? { statut } : {}),
      page: 1,
      limit: 30
    },
    !isLocalMode
  );

  const items = React.useMemo<readonly Supplier[]>(() => {
    if (isLocalMode) return providedSuppliers;
    return suppliersQuery.data?.data ?? [];
  }, [isLocalMode, providedSuppliers, suppliersQuery.data]);

  const foundInList = React.useMemo(
    () => (value ? items.find((s) => s.id === value) ?? null : null),
    [items, value]
  );

  const needsDetailFetch =
    !isLocalMode &&
    Boolean(value) &&
    !foundInList &&
    fallbackSupplier?.id !== value &&
    cachedSelected?.id !== value;

  const detailQuery = useSupplierQuery(needsDetailFetch ? value : null);

  const resolvedSelected = React.useMemo<Supplier | null>(() => {
    if (!value) return null;
    if (foundInList) return foundInList;
    if (fallbackSupplier && fallbackSupplier.id === value) return fallbackSupplier;
    if (cachedSelected && cachedSelected.id === value) return cachedSelected;
    if (detailQuery.data && detailQuery.data.id === value) return detailQuery.data;
    return null;
  }, [value, foundInList, fallbackSupplier, cachedSelected, detailQuery.data]);

  const handleChange = React.useCallback(
    (nextId: string, nextItem: Supplier | null) => {
      setCachedSelected(nextItem);
      onChange(nextId, nextItem);
    },
    [onChange]
  );

  const filterLocal = React.useCallback((supplier: Supplier, q: string) => {
    if (supplier.code.toLowerCase().includes(q)) return true;
    if (supplier.raison_sociale.toLowerCase().includes(q)) return true;
    if (supplier.matricule_fiscal?.toLowerCase().includes(q)) return true;
    return false;
  }, []);

  const resolvedClearLabel = clearLabel ?? t("combobox.supplier.allSuppliers");
  const resolvedPlaceholder =
    placeholder ??
    (allowClear ? resolvedClearLabel : t("combobox.supplier.selectPlaceholder"));

  return (
    <SearchableCombobox<Supplier>
      items={items}
      getItemId={(s) => s.id}
      value={value}
      selectedItem={resolvedSelected}
      onChange={handleChange}
      filterItem={isLocalMode ? filterLocal : undefined}
      searchValue={isLocalMode ? undefined : search}
      onSearchChange={isLocalMode ? undefined : setSearch}
      isLoading={!isLocalMode && (suppliersQuery.isFetching || detailQuery.isFetching)}
      allowClear={allowClear}
      clearLabel={resolvedClearLabel}
      placeholder={resolvedPlaceholder}
      searchPlaceholder={searchPlaceholder ?? t("combobox.supplier.searchPlaceholder")}
      emptyLabel={emptyLabel ?? t("combobox.supplier.noResults")}
      disabled={disabled}
      error={error}
      id={id}
      ariaRequired={ariaRequired}
      ariaLabel={ariaLabel}
      className={className}
      triggerClassName={triggerClassName}
      popoverMinWidth={340}
      triggerRef={triggerRef}
      renderTriggerValue={(supplier) => (
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <span dir="ltr" className="shrink-0 font-mono font-semibold text-primary tabular-nums">
            {supplier.code}
          </span>
          <span className="truncate text-foreground">{supplier.raison_sociale}</span>
        </span>
      )}
      renderOption={(supplier) => {
        const categoryKey = `combobox.supplier.categories.${supplier.categorie_fournisseur}`;
        const categoryLabel = t(categoryKey);
        return (
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span dir="ltr" className="shrink-0 font-mono font-semibold tabular-nums">
                  {supplier.code}
                </span>
                <span className="truncate font-medium text-foreground">
                  {supplier.raison_sociale}
                </span>
              </div>
              <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px] font-normal">
                {categoryLabel !== categoryKey ? categoryLabel : supplier.categorie_fournisseur}
              </Badge>
            </div>
            {supplier.matricule_fiscal ? (
              <div
                dir="ltr"
                className="truncate font-mono text-[11px] text-muted-foreground tabular-nums"
              >
                {t("combobox.client.taxIdPrefix")}: {supplier.matricule_fiscal}
              </div>
            ) : null}
          </div>
        );
      }}
    />
  );
}
