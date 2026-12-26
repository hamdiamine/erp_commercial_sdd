import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  useCustomerQuery,
  useCustomersQuery
} from "../features/referentials/customers-hooks.js";
import type { Customer, CustomerStatus } from "../features/referentials/types.js";
import {
  SearchableCombobox,
  type SearchableComboboxTriggerContext
} from "./searchable-combobox.js";

export interface ClientComboboxItem {
  id: string;
  code_client: string;
  raison_sociale: string;
  matricule_fiscal?: string | null;
}

export interface ClientComboboxProps<T extends ClientComboboxItem = Customer> {
  value: string;
  onChange: (clientId: string, customer: T | null) => void;
  customers?: readonly T[] | undefined;
  fallbackCustomer?: T | null | undefined;
  statut?: CustomerStatus | undefined;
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
  customTrigger?: ((ctx: SearchableComboboxTriggerContext) => React.ReactNode) | undefined;
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function ClientCombobox<T extends ClientComboboxItem = Customer>({
  value,
  onChange,
  customers: providedCustomers,
  fallbackCustomer,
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
  triggerRef,
  customTrigger
}: ClientComboboxProps<T>) {
  const { t } = useTranslation("common");
  const isLocalMode = providedCustomers !== undefined;

  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [cachedSelected, setCachedSelected] = React.useState<T | null>(null);

  const customersQuery = useCustomersQuery(
    {
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(statut ? { statut } : {}),
      page: 1,
      limit: 30
    },
    !isLocalMode
  );

  const items = React.useMemo<readonly T[]>(() => {
    if (isLocalMode) return providedCustomers;
    return (customersQuery.data?.data ?? []) as unknown as readonly T[];
  }, [isLocalMode, providedCustomers, customersQuery.data]);

  const foundInList = React.useMemo(
    () => (value ? items.find((c) => c.id === value) ?? null : null),
    [items, value]
  );

  const needsDetailFetch =
    !isLocalMode &&
    Boolean(value) &&
    !foundInList &&
    fallbackCustomer?.id !== value &&
    cachedSelected?.id !== value;

  const detailQuery = useCustomerQuery(needsDetailFetch ? value : null);

  const resolvedSelected = React.useMemo<T | null>(() => {
    if (!value) return null;
    if (foundInList) return foundInList;
    if (fallbackCustomer && fallbackCustomer.id === value) return fallbackCustomer;
    if (cachedSelected && cachedSelected.id === value) return cachedSelected;
    if (detailQuery.data && detailQuery.data.id === value) {
      return detailQuery.data as unknown as T;
    }
    return null;
  }, [value, foundInList, fallbackCustomer, cachedSelected, detailQuery.data]);

  const handleChange = React.useCallback(
    (nextId: string, nextItem: T | null) => {
      setCachedSelected(nextItem);
      onChange(nextId, nextItem);
    },
    [onChange]
  );

  const filterLocal = React.useCallback((customer: T, q: string) => {
    if (customer.code_client.toLowerCase().includes(q)) return true;
    if (customer.raison_sociale.toLowerCase().includes(q)) return true;
    if (customer.matricule_fiscal?.toLowerCase().includes(q)) return true;
    return false;
  }, []);

  const resolvedClearLabel = clearLabel ?? t("combobox.client.allClients");
  const resolvedPlaceholder =
    placeholder ??
    (allowClear ? resolvedClearLabel : t("combobox.client.selectPlaceholder"));

  return (
    <SearchableCombobox<T>
      items={items}
      getItemId={(c) => c.id}
      value={value}
      selectedItem={resolvedSelected}
      onChange={handleChange}
      filterItem={isLocalMode ? filterLocal : undefined}
      searchValue={isLocalMode ? undefined : search}
      onSearchChange={isLocalMode ? undefined : setSearch}
      isLoading={!isLocalMode && (customersQuery.isFetching || detailQuery.isFetching)}
      allowClear={allowClear}
      clearLabel={resolvedClearLabel}
      placeholder={resolvedPlaceholder}
      searchPlaceholder={searchPlaceholder ?? t("combobox.client.searchPlaceholder")}
      emptyLabel={emptyLabel ?? t("combobox.client.noResults")}
      disabled={disabled}
      error={error}
      id={id}
      ariaRequired={ariaRequired}
      ariaLabel={ariaLabel}
      className={className}
      triggerClassName={triggerClassName}
      popoverMinWidth={340}
      triggerRef={triggerRef}
      customTrigger={customTrigger}
      renderTriggerValue={(client) => (
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <span dir="ltr" className="shrink-0 font-mono font-semibold text-primary tabular-nums">
            {client.code_client}
          </span>
          <span className="truncate text-foreground">{client.raison_sociale}</span>
          {client.matricule_fiscal ? (
            <span
              dir="ltr"
              className="hidden shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums sm:inline"
            >
              ({client.matricule_fiscal})
            </span>
          ) : null}
        </span>
      )}
      renderOption={(client) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span dir="ltr" className="shrink-0 font-mono font-semibold tabular-nums">
              {client.code_client}
            </span>
            <span className="truncate font-medium text-foreground">{client.raison_sociale}</span>
          </div>
          {client.matricule_fiscal ? (
            <div
              dir="ltr"
              className="truncate font-mono text-[11px] text-muted-foreground tabular-nums"
            >
              {t("combobox.client.taxIdPrefix")}: {client.matricule_fiscal}
            </div>
          ) : null}
        </div>
      )}
    />
  );
}
