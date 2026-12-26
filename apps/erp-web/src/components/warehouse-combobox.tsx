import * as React from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@repo/ui";
import { useWarehousesQuery } from "../features/inventory/hooks.js";
import type { Warehouse } from "../features/inventory/types.js";
import type { ActiveStatus } from "../features/referentials/types.js";
import { SearchableCombobox } from "./searchable-combobox.js";

export interface WarehouseComboboxProps {
  value: string;
  onChange: (warehouseId: string, warehouse: Warehouse | null) => void;
  warehouses?: readonly Warehouse[] | undefined;
  statut?: ActiveStatus | undefined;
  excludeId?: string | undefined;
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

export function WarehouseCombobox({
  value,
  onChange,
  warehouses: providedWarehouses,
  statut,
  excludeId,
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
}: WarehouseComboboxProps) {
  const { t, i18n } = useTranslation("common");
  const isAr = i18n.language === "ar";
  const isExternalList = providedWarehouses !== undefined;

  const warehousesQuery = useWarehousesQuery(statut ? { statut } : {}, !isExternalList);

  const allWarehouses = React.useMemo<readonly Warehouse[]>(() => {
    if (isExternalList) return providedWarehouses;
    return warehousesQuery.data ?? [];
  }, [isExternalList, providedWarehouses, warehousesQuery.data]);

  const visibleWarehouses = React.useMemo(() => {
    if (!excludeId) return allWarehouses;
    return allWarehouses.filter((w) => w.id !== excludeId);
  }, [allWarehouses, excludeId]);

  const selectedWarehouse = React.useMemo(
    () => (value ? allWarehouses.find((w) => w.id === value) ?? null : null),
    [allWarehouses, value]
  );

  const filterWarehouse = React.useCallback((warehouse: Warehouse, q: string) => {
    if (warehouse.code.toLowerCase().includes(q)) return true;
    if (warehouse.libelle_fr.toLowerCase().includes(q)) return true;
    if (warehouse.libelle_ar?.toLowerCase().includes(q)) return true;
    return false;
  }, []);

  const getLabel = (warehouse: Warehouse) =>
    isAr && warehouse.libelle_ar ? warehouse.libelle_ar : warehouse.libelle_fr;

  const resolvedClearLabel = clearLabel ?? t("combobox.warehouse.allWarehouses");
  const resolvedPlaceholder =
    placeholder ??
    (allowClear ? resolvedClearLabel : t("combobox.warehouse.selectPlaceholder"));

  return (
    <SearchableCombobox<Warehouse>
      items={visibleWarehouses}
      getItemId={(w) => w.id}
      value={value}
      selectedItem={selectedWarehouse}
      onChange={onChange}
      filterItem={filterWarehouse}
      isLoading={!isExternalList && warehousesQuery.isLoading}
      allowClear={allowClear}
      clearLabel={resolvedClearLabel}
      placeholder={resolvedPlaceholder}
      searchPlaceholder={searchPlaceholder ?? t("combobox.warehouse.searchPlaceholder")}
      emptyLabel={emptyLabel ?? t("combobox.warehouse.noResults")}
      disabled={disabled}
      error={error}
      id={id}
      ariaRequired={ariaRequired}
      ariaLabel={ariaLabel}
      className={className}
      triggerClassName={triggerClassName}
      popoverMinWidth={300}
      triggerRef={triggerRef}
      renderTriggerValue={(warehouse) => (
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <span dir="ltr" className="shrink-0 font-mono font-semibold text-primary tabular-nums">
            {warehouse.code}
          </span>
          <span className="truncate text-foreground">{getLabel(warehouse)}</span>
          {warehouse.est_defaut ? (
            <Badge
              variant="secondary"
              className="hidden shrink-0 px-1.5 py-0 text-[10px] font-normal sm:inline-flex"
            >
              {t("combobox.warehouse.defaultBadge")}
            </Badge>
          ) : null}
        </span>
      )}
      renderOption={(warehouse) => (
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span dir="ltr" className="shrink-0 font-mono font-semibold tabular-nums">
              {warehouse.code}
            </span>
            <span className="truncate text-foreground">{getLabel(warehouse)}</span>
          </div>
          {warehouse.est_defaut ? (
            <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[10px] font-normal">
              {t("combobox.warehouse.defaultBadge")}
            </Badge>
          ) : null}
        </div>
      )}
    />
  );
}
