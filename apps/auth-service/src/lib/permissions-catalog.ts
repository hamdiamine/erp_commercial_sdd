export interface PermissionSeedDefinition {
  code: string;
  type: "MENU" | "ACTION";
  module: string;
  label_key: string;
}

/**
 * Catalogue global des permissions V1 (MENU et ACTION) groupées par module.
 */
export const V1_PERMISSIONS_CATALOG: readonly PermissionSeedDefinition[] = [
  // Module AUTH
  { code: "menu:dashboard", type: "MENU", module: "AUTH", label_key: "permissions.auth.menuDashboard" },
  { code: "menu:users", type: "MENU", module: "AUTH", label_key: "permissions.auth.menuUsers" },
  { code: "users:manage", type: "ACTION", module: "AUTH", label_key: "permissions.auth.usersManage" },
  { code: "menu:roles", type: "MENU", module: "AUTH", label_key: "permissions.auth.menuRoles" },
  { code: "roles:manage", type: "ACTION", module: "AUTH", label_key: "permissions.auth.rolesManage" },
  { code: "audit:read", type: "ACTION", module: "AUTH", label_key: "permissions.auth.auditRead" },

  // Module SETTINGS
  { code: "menu:settings", type: "MENU", module: "SETTINGS", label_key: "permissions.settings.menuSettings" },
  { code: "tenant:settings", type: "ACTION", module: "SETTINGS", label_key: "permissions.settings.tenantSettings" },
  { code: "fiscal_years:manage", type: "ACTION", module: "SETTINGS", label_key: "permissions.settings.fiscalYearsManage" },

  // Module REFERENTIALS
  { code: "menu:referentials", type: "MENU", module: "REFERENTIALS", label_key: "permissions.referentials.menuReferentials" },
  { code: "referentials:read", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.read" },
  { code: "parameters:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.parametersManage" },
  { code: "vocabularies:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.vocabulariesManage" },
  { code: "sectors:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.sectorsManage" },
  { code: "customers:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.customersManage" },
  { code: "suppliers:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.suppliersManage" },
  { code: "products:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.productsManage" },
  { code: "referentials.characteristic_profiles.read", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.characteristicProfilesRead" },
  { code: "referentials.characteristic_profiles.write", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.characteristicProfilesWrite" },
  { code: "taxes:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.taxesManage" },
  { code: "price_lists:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.priceListsManage" },
  { code: "payment_terms:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.paymentTermsManage" },
  { code: "reasons_dunning:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.reasonsDunningManage" },
  { code: "penalty_formulas:manage", type: "ACTION", module: "REFERENTIALS", label_key: "permissions.referentials.penaltyFormulasManage" },

  // Module SALES
  { code: "menu:sales", type: "MENU", module: "SALES", label_key: "permissions.sales.menuSales" },
  { code: "sales:read", type: "ACTION", module: "SALES", label_key: "permissions.sales.read" },
  { code: "quote:create", type: "ACTION", module: "SALES", label_key: "permissions.sales.quoteCreate" },
  { code: "quote:validate", type: "ACTION", module: "SALES", label_key: "permissions.sales.quoteValidate" },
  { code: "sales.quotes.unlock_expired", type: "ACTION", module: "SALES", label_key: "permissions.sales.quotesUnlockExpired" },
  { code: "order:create", type: "ACTION", module: "SALES", label_key: "permissions.sales.orderCreate" },
  { code: "order:unblock_credit", type: "ACTION", module: "SALES", label_key: "permissions.sales.orderUnblockCredit" },
  { code: "order:close_cancel", type: "ACTION", module: "SALES", label_key: "permissions.sales.orderCloseCancel" },
  { code: "sales.orders.read", type: "ACTION", module: "SALES", label_key: "permissions.sales.ordersRead" },
  { code: "sales.orders.write", type: "ACTION", module: "SALES", label_key: "permissions.sales.ordersWrite" },
  { code: "sales.orders.unblock", type: "ACTION", module: "SALES", label_key: "permissions.sales.ordersUnblock" },
  { code: "sales.orders.close", type: "ACTION", module: "SALES", label_key: "permissions.sales.ordersClose" },
  { code: "sales.orders.cancel.request", type: "ACTION", module: "SALES", label_key: "permissions.sales.ordersCancelRequest" },
  { code: "sales.orders.cancel.validate", type: "ACTION", module: "SALES", label_key: "permissions.sales.ordersCancelValidate" },
  { code: "delivery_note:create", type: "ACTION", module: "SALES", label_key: "permissions.sales.deliveryNoteCreate" },
  { code: "delivery_note:validate", type: "ACTION", module: "SALES", label_key: "permissions.sales.deliveryNoteValidate" },
  { code: "delivery_note:cancel", type: "ACTION", module: "SALES", label_key: "permissions.sales.deliveryNoteCancel" },
  { code: "sales.delivery_notes.read", type: "ACTION", module: "SALES", label_key: "permissions.sales.deliveryNotesRead" },
  { code: "sales.delivery_notes.write", type: "ACTION", module: "SALES", label_key: "permissions.sales.deliveryNotesWrite" },
  { code: "sales.delivery_notes.validate", type: "ACTION", module: "SALES", label_key: "permissions.sales.deliveryNotesValidate" },
  { code: "sales.delivery_notes.cancel", type: "ACTION", module: "SALES", label_key: "permissions.sales.deliveryNotesCancel" },
  { code: "invoice:create", type: "ACTION", module: "SALES", label_key: "permissions.sales.invoiceCreate" },
  { code: "invoice:validate", type: "ACTION", module: "SALES", label_key: "permissions.sales.invoiceValidate" },
  { code: "invoice:cancel_validation", type: "ACTION", module: "SALES", label_key: "permissions.sales.invoiceCancelValidation" },
  { code: "sales.invoices.read", type: "ACTION", module: "SALES", label_key: "permissions.sales.invoicesRead" },
  { code: "sales.invoices.write", type: "ACTION", module: "SALES", label_key: "permissions.sales.invoicesWrite" },
  { code: "sales.invoices.validate", type: "ACTION", module: "SALES", label_key: "permissions.sales.invoicesValidate" },
  { code: "credit_note:create", type: "ACTION", module: "SALES", label_key: "permissions.sales.creditNoteCreate" },
  { code: "credit_note:validate", type: "ACTION", module: "SALES", label_key: "permissions.sales.creditNoteValidate" },
  { code: "credit_note:reopen_sources", type: "ACTION", module: "SALES", label_key: "permissions.sales.creditNoteReopenSources" },
  { code: "sales.credit_notes.read", type: "ACTION", module: "SALES", label_key: "permissions.sales.creditNotesRead" },
  { code: "sales.credit_notes.write", type: "ACTION", module: "SALES", label_key: "permissions.sales.creditNotesWrite" },
  { code: "sales.credit_notes.validate", type: "ACTION", module: "SALES", label_key: "permissions.sales.creditNotesValidate" },
  { code: "payment:record", type: "ACTION", module: "SALES", label_key: "permissions.sales.paymentRecord" },

  // Module TREASURY (04-payments-collections)
  { code: "menu:treasury", type: "MENU", module: "TREASURY", label_key: "permissions.treasury.menuTreasury" },
  { code: "treasury:read", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.read" },
  { code: "treasury:accounts_manage", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.accountsManage" },
  { code: "payment:create", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.paymentCreate" },
  { code: "payment:allocate", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.paymentAllocate" },
  { code: "payment:cancel", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.paymentCancel" },
  { code: "payment:clear_bounce", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.paymentClearBounce" },
  { code: "remittance:manage", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.remittanceManage" },
  { code: "withholding_tax:cancel", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.withholdingTaxCancel" },
  { code: "cash_session:operate", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.cashSessionOperate" },
  { code: "cash_session:close", type: "ACTION", module: "TREASURY", label_key: "permissions.treasury.cashSessionClose" },

  // Module INVENTORY (07-inventory-stock — Phase 2 Lot 1)
  { code: "menu:inventory", type: "MENU", module: "INVENTORY", label_key: "permissions.inventory.menuInventory" },
  { code: "inventory:read", type: "ACTION", module: "INVENTORY", label_key: "permissions.inventory.read" },
  { code: "warehouse:manage", type: "ACTION", module: "INVENTORY", label_key: "permissions.inventory.warehouseManage" },
  { code: "stock:adjust", type: "ACTION", module: "INVENTORY", label_key: "permissions.inventory.stockAdjust" },
  { code: "stock_transfer:create", type: "ACTION", module: "INVENTORY", label_key: "permissions.inventory.stockTransferCreate" },
  { code: "stock_transfer:validate", type: "ACTION", module: "INVENTORY", label_key: "permissions.inventory.stockTransferValidate" },
  { code: "stock_inventory:create", type: "ACTION", module: "INVENTORY", label_key: "permissions.inventory.stockInventoryCreate" },
  { code: "stock_inventory:validate", type: "ACTION", module: "INVENTORY", label_key: "permissions.inventory.stockInventoryValidate" },
  { code: "stock:close_period", type: "ACTION", module: "INVENTORY", label_key: "permissions.inventory.stockClosePeriod" },

  // Module PURCHASING (08-purchasing — Phase 2 Lot 1C)
  { code: "menu:purchasing", type: "MENU", module: "PURCHASING", label_key: "permissions.purchasing.menuPurchasing" },
  { code: "purchasing:read", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.read" },
  { code: "purchase_order:create", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.purchaseOrderCreate" },
  { code: "purchase_order:validate", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.purchaseOrderValidate" },
  { code: "goods_receipt:create", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.goodsReceiptCreate" },
  { code: "goods_receipt:validate", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.goodsReceiptValidate" },
  { code: "supplier_invoice:create", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.supplierInvoiceCreate" },
  { code: "supplier_invoice:validate", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.supplierInvoiceValidate" },
  { code: "supplier_credit_note:create", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.supplierCreditNoteCreate" },
  { code: "supplier_credit_note:validate", type: "ACTION", module: "PURCHASING", label_key: "permissions.purchasing.supplierCreditNoteValidate" }
] as const;
