import * as React from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Toaster } from "sonner";
import { DirectionProvider } from "@repo/ui";
import { AppShell } from "./components/app-shell.js";
import { ProtectedRoute } from "./features/auth/protected-route.js";
import { AUTH_ME_QUERY_KEY } from "./features/auth/use-permissions.js";
import { getDirection, type SupportedLanguage } from "./i18n/config.js";
import { setUnauthorizedHandler } from "./lib/api-client.js";
import { CompanySettingsPage } from "./pages/company-settings-page.js";
import { HomePage } from "./pages/home-page.js";
import { LoginPage } from "./pages/login-page.js";
import { ParametersPage } from "./pages/referentials/parameters-page.js";
import { SectorsPage } from "./pages/referentials/sectors-page.js";
import { VatPage } from "./pages/referentials/vat-page.js";
import { CatalogPage } from "./pages/referentials/catalog-page.js";
import { CharacteristicProfilesPage } from "./pages/referentials/characteristic-profiles-page.js";
import { PricingPage } from "./pages/referentials/pricing-page.js";
import { PaymentTermsPage } from "./pages/referentials/payment-terms-page.js";
import { ReasonsDunningPage } from "./pages/referentials/reasons-dunning-page.js";
import { CustomerCategoriesPage } from "./pages/referentials/customer-categories-page.js";
import { CustomersPage } from "./pages/referentials/customers-page.js";
import { CustomerFormPage } from "./pages/referentials/customer-form-page.js";
import { SuppliersPage } from "./pages/referentials/suppliers-page.js";
import { SupplierFormPage } from "./pages/referentials/supplier-form-page.js";
import { WarehousesPage } from "./pages/inventory/warehouses-page.js";
import { StockLevelsPage } from "./pages/inventory/stock-levels-page.js";
import { StockMovementsPage } from "./pages/inventory/stock-movements-page.js";
import { StockTransfersListPage } from "./pages/inventory/stock-transfers-list-page.js";
import { StockTransferWorkspacePage } from "./pages/inventory/stock-transfer-workspace-page.js";
import { StockInventoriesListPage } from "./pages/inventory/stock-inventories-list-page.js";
import { StockInventoryWorkspacePage } from "./pages/inventory/stock-inventory-workspace-page.js";
import { StockClosingsPage } from "./pages/inventory/stock-closings-page.js";
import { PurchaseOrdersListPage } from "./pages/purchasing/purchase-orders-list-page.js";
import { PurchaseOrderWorkspacePage } from "./pages/purchasing/purchase-order-workspace-page.js";
import { GoodsReceiptsListPage } from "./pages/purchasing/goods-receipts-list-page.js";
import { GoodsReceiptWorkspacePage } from "./pages/purchasing/goods-receipt-workspace-page.js";
import { SupplierInvoicesListPage } from "./pages/purchasing/supplier-invoices-list-page.js";
import { SupplierInvoiceWorkspacePage } from "./pages/purchasing/supplier-invoice-workspace-page.js";
import { SupplierCreditNotesListPage } from "./pages/purchasing/supplier-credit-notes-list-page.js";
import { SupplierCreditNoteWorkspacePage } from "./pages/purchasing/supplier-credit-note-workspace-page.js";
import { Customer360Page } from "./pages/referentials/customer-360-page.js";
import { Clients360DirectoryPage } from "./pages/sales/clients-360-directory-page.js";
import { PriceListsPage } from "./pages/referentials/price-lists-page.js";
import { PenaltyFormulasPage } from "./pages/referentials/penalty-formulas-page.js";
import { VocabulariesPage } from "./pages/referentials/vocabularies-page.js";
import { QuotesListPage } from "./pages/sales/quotes-list-page.js";
import { QuoteWorkspacePage } from "./pages/sales/quote-workspace-page.js";
import { OrdersListPage } from "./pages/sales/orders-list-page.js";
import { OrderWorkspacePage } from "./pages/sales/order-workspace-page.js";
import { DeliveryNotesListPage } from "./pages/sales/delivery-notes-list-page.js";
import { DeliveryNoteWorkspacePage } from "./pages/sales/delivery-note-workspace-page.js";
import { InvoicesListPage } from "./pages/sales/invoices-list-page.js";
import { InvoiceWorkspacePage } from "./pages/sales/invoice-workspace-page.js";
import { CreditNotesListPage } from "./pages/sales/credit-notes-list-page.js";
import { CreditNoteWorkspacePage } from "./pages/sales/credit-note-workspace-page.js";
import { TreasuryAccountsPage } from "./pages/treasury/treasury-accounts-page.js";
import { PaymentsListPage } from "./pages/treasury/payments-list-page.js";
import { PaymentWorkspacePage } from "./pages/treasury/payment-workspace-page.js";
import { PortfolioPage } from "./pages/treasury/portfolio-page.js";
import { RemittancesPage } from "./pages/treasury/remittances-page.js";
import { RemittanceWorkspacePage } from "./pages/treasury/remittance-workspace-page.js";
import { RolesPage } from "./pages/roles-page.js";
import { UsersPage } from "./pages/users-page.js";
import { ThemeProvider } from "./providers/theme-provider.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
});

function LegacyCustomersListRedirect() {
  const [searchParams] = useSearchParams();
  const selectedId = searchParams.get("selectedId");
  if (selectedId) {
    return <Navigate to={`/clients/${encodeURIComponent(selectedId)}`} replace />;
  }
  return <Navigate to="/referentials/clients" replace />;
}

function LegacyCustomerEditRedirect() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  if (!id) {
    return <Navigate to="/referentials/clients" replace />;
  }
  return (
    <Navigate
      to={`/referentials/clients/${encodeURIComponent(id)}/edit${location.search}`}
      state={location.state}
      replace
    />
  );
}

function LegacyCustomer360Redirect() {
  const { id } = useParams<{ id: string }>();
  if (!id) {
    return <Navigate to="/clients" replace />;
  }
  return <Navigate to={`/clients/${encodeURIComponent(id)}`} replace />;
}

export function App() {
  const { i18n } = useTranslation("common");
  const lang: SupportedLanguage = i18n.language === "ar" ? "ar" : "fr";
  const dir = getDirection(lang);

  React.useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <DirectionProvider dir={dir}>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<HomePage />} />
                <Route
                  path="sales/quotes"
                  element={
                    <ProtectedRoute anyOf={["sales:read", "quote:create", "quote:validate"]}>
                      <QuotesListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/quotes/new"
                  element={
                    <ProtectedRoute permission="quote:create">
                      <QuoteWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/quotes/:id"
                  element={
                    <ProtectedRoute anyOf={["sales:read", "quote:create", "quote:validate"]}>
                      <QuoteWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/orders"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "sales:read",
                        "sales.orders.read",
                        "order:create",
                        "sales.orders.write",
                        "order:unblock_credit",
                        "sales.orders.unblock",
                        "order:close_cancel",
                        "sales.orders.cancel.validate"
                      ]}
                    >
                      <OrdersListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/orders/new"
                  element={
                    <ProtectedRoute anyOf={["order:create", "sales.orders.write"]}>
                      <OrderWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/orders/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "sales:read",
                        "sales.orders.read",
                        "order:create",
                        "sales.orders.write",
                        "order:unblock_credit",
                        "sales.orders.unblock",
                        "order:close_cancel",
                        "sales.orders.cancel.validate"
                      ]}
                    >
                      <OrderWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/delivery-notes"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "sales:read",
                        "sales.delivery_notes.read",
                        "delivery_note:create",
                        "sales.delivery_notes.write",
                        "delivery_note:validate",
                        "sales.delivery_notes.validate"
                      ]}
                    >
                      <DeliveryNotesListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/delivery-notes/new"
                  element={
                    <ProtectedRoute
                      anyOf={["delivery_note:create", "sales.delivery_notes.write"]}
                    >
                      <DeliveryNoteWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/delivery-notes/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "sales:read",
                        "sales.delivery_notes.read",
                        "delivery_note:create",
                        "sales.delivery_notes.write",
                        "delivery_note:validate",
                        "sales.delivery_notes.validate"
                      ]}
                    >
                      <DeliveryNoteWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/invoices"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "sales:read",
                        "sales.invoices.read",
                        "invoice:create",
                        "sales.invoices.write",
                        "invoice:validate",
                        "sales.invoices.validate"
                      ]}
                    >
                      <InvoicesListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/invoices/new"
                  element={
                    <ProtectedRoute anyOf={["invoice:create", "sales.invoices.write"]}>
                      <InvoiceWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/invoices/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "sales:read",
                        "sales.invoices.read",
                        "invoice:create",
                        "sales.invoices.write",
                        "invoice:validate",
                        "sales.invoices.validate"
                      ]}
                    >
                      <InvoiceWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/credit-notes"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "sales:read",
                        "sales.credit_notes.read",
                        "credit_note:create",
                        "sales.credit_notes.write",
                        "credit_note:validate",
                        "sales.credit_notes.validate"
                      ]}
                    >
                      <CreditNotesListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/credit-notes/new"
                  element={
                    <ProtectedRoute anyOf={["credit_note:create", "sales.credit_notes.write"]}>
                      <CreditNoteWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="sales/credit-notes/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "sales:read",
                        "sales.credit_notes.read",
                        "credit_note:create",
                        "sales.credit_notes.write",
                        "credit_note:validate",
                        "sales.credit_notes.validate"
                      ]}
                    >
                      <CreditNoteWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="treasury/accounts"
                  element={
                    <ProtectedRoute anyOf={["treasury:read", "treasury:accounts_manage"]}>
                      <TreasuryAccountsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="treasury/payments"
                  element={
                    <ProtectedRoute
                      anyOf={["treasury:read", "payment:create", "payment:allocate", "payment:cancel"]}
                    >
                      <PaymentsListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="treasury/payments/new"
                  element={
                    <ProtectedRoute permission="payment:create">
                      <PaymentWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="treasury/payments/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "treasury:read",
                        "payment:create",
                        "payment:allocate",
                        "payment:cancel",
                        "payment:clear_bounce",
                        "remittance:manage",
                        "withholding_tax:cancel"
                      ]}
                    >
                      <PaymentWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="treasury/portfolio"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "treasury:read",
                        "remittance:manage",
                        "payment:clear_bounce",
                        "payment:create"
                      ]}
                    >
                      <PortfolioPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="treasury/remittances"
                  element={
                    <ProtectedRoute
                      anyOf={["treasury:read", "remittance:manage", "payment:clear_bounce"]}
                    >
                      <RemittancesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="treasury/remittances/new"
                  element={
                    <ProtectedRoute permission="remittance:manage">
                      <RemittanceWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="treasury/remittances/:id"
                  element={
                    <ProtectedRoute
                      anyOf={["treasury:read", "remittance:manage", "payment:clear_bounce"]}
                    >
                      <RemittanceWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="settings/company"
                  element={
                    <ProtectedRoute anyOf={["tenant:settings", "fiscal_years:manage"]}>
                      <CompanySettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="settings/users"
                  element={
                    <ProtectedRoute permission="users:manage">
                      <UsersPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="settings/roles"
                  element={
                    <ProtectedRoute permission="roles:manage">
                      <RolesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/parameters"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "parameters:manage"]}>
                      <ParametersPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/vocabularies"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "vocabularies:manage"]}>
                      <VocabulariesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/sectors"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "sectors:manage"]}>
                      <SectorsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/vat"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "taxes:manage"]}>
                      <VatPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/catalog"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "products:manage"]}>
                      <CatalogPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/characteristic-profiles"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "referentials:read",
                        "products:manage",
                        "referentials.characteristic_profiles.read",
                        "referentials.characteristic_profiles.write"
                      ]}
                    >
                      <CharacteristicProfilesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/pricing"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "price_lists:manage"]}>
                      <PricingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/payment-terms"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "payment_terms:manage"]}>
                      <PaymentTermsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/reasons-dunning"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "reasons_dunning:manage"]}>
                      <ReasonsDunningPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/customer-categories"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "customers:manage"]}>
                      <CustomerCategoriesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="clients"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "referentials:read",
                        "customers:manage",
                        "sales:read",
                        "sales.invoices.read",
                        "treasury:read"
                      ]}
                    >
                      <Clients360DirectoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="clients/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "referentials:read",
                        "customers:manage",
                        "sales:read",
                        "sales.invoices.read",
                        "treasury:read"
                      ]}
                    >
                      <Customer360Page />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/clients"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "customers:manage"]}>
                      <CustomersPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/clients/new"
                  element={
                    <ProtectedRoute permission="customers:manage">
                      <CustomerFormPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/clients/:id/edit"
                  element={
                    <ProtectedRoute permission="customers:manage">
                      <CustomerFormPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/suppliers"
                  element={
                    <ProtectedRoute
                      anyOf={["referentials:read", "suppliers:manage", "purchasing:read"]}
                    >
                      <SuppliersPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/suppliers/new"
                  element={
                    <ProtectedRoute permission="suppliers:manage">
                      <SupplierFormPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/suppliers/:id/edit"
                  element={
                    <ProtectedRoute permission="suppliers:manage">
                      <SupplierFormPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/warehouses"
                  element={
                    <ProtectedRoute
                      anyOf={["inventory:read", "warehouse:manage", "stock:adjust"]}
                    >
                      <WarehousesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="inventory/warehouses"
                  element={<Navigate to="/referentials/warehouses" replace />}
                />
                <Route
                  path="stock/levels"
                  element={
                    <ProtectedRoute
                      anyOf={["inventory:read", "stock:adjust", "sales:read", "purchasing:read"]}
                    >
                      <StockLevelsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="inventory/stock"
                  element={<Navigate to="/stock/levels" replace />}
                />
                <Route
                  path="stock/movements"
                  element={
                    <ProtectedRoute anyOf={["inventory:read", "stock:adjust"]}>
                      <StockMovementsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="inventory/movements"
                  element={<Navigate to="/stock/movements" replace />}
                />
                <Route
                  path="stock/transfers"
                  element={
                    <ProtectedRoute
                      anyOf={["inventory:read", "stock_transfer:create", "stock_transfer:validate"]}
                    >
                      <StockTransfersListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="stock/transfers/new"
                  element={
                    <ProtectedRoute permission="stock_transfer:create">
                      <StockTransferWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="stock/transfers/:id"
                  element={
                    <ProtectedRoute
                      anyOf={["inventory:read", "stock_transfer:create", "stock_transfer:validate"]}
                    >
                      <StockTransferWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="inventory/transfers"
                  element={<Navigate to="/stock/transfers" replace />}
                />
                <Route
                  path="stock/inventories"
                  element={
                    <ProtectedRoute
                      anyOf={["inventory:read", "stock_inventory:create", "stock_inventory:validate"]}
                    >
                      <StockInventoriesListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="stock/inventories/new"
                  element={
                    <ProtectedRoute permission="stock_inventory:create">
                      <StockInventoryWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="stock/inventories/:id"
                  element={
                    <ProtectedRoute
                      anyOf={["inventory:read", "stock_inventory:create", "stock_inventory:validate"]}
                    >
                      <StockInventoryWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="inventory/inventories"
                  element={<Navigate to="/stock/inventories" replace />}
                />
                <Route
                  path="stock/closings"
                  element={
                    <ProtectedRoute anyOf={["inventory:read", "stock:close_period"]}>
                      <StockClosingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="inventory/closings"
                  element={<Navigate to="/stock/closings" replace />}
                />
                {/* Phase 2 Lot 1C — Purchasing (BC, BR, Supplier Invoices, Supplier Credit Notes) */}
                <Route
                  path="purchases/orders"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "purchasing:read",
                        "purchase_order:create",
                        "purchase_order:validate"
                      ]}
                    >
                      <PurchaseOrdersListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/orders/new"
                  element={
                    <ProtectedRoute permission="purchase_order:create">
                      <PurchaseOrderWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/orders/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "purchasing:read",
                        "purchase_order:create",
                        "purchase_order:validate"
                      ]}
                    >
                      <PurchaseOrderWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/receipts"
                  element={
                    <ProtectedRoute
                      anyOf={["purchasing:read", "goods_receipt:create", "goods_receipt:validate"]}
                    >
                      <GoodsReceiptsListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/receipts/new"
                  element={
                    <ProtectedRoute permission="goods_receipt:create">
                      <GoodsReceiptWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/receipts/:id"
                  element={
                    <ProtectedRoute
                      anyOf={["purchasing:read", "goods_receipt:create", "goods_receipt:validate"]}
                    >
                      <GoodsReceiptWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/invoices"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "purchasing:read",
                        "supplier_invoice:create",
                        "supplier_invoice:validate"
                      ]}
                    >
                      <SupplierInvoicesListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/invoices/new"
                  element={
                    <ProtectedRoute permission="supplier_invoice:create">
                      <SupplierInvoiceWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/invoices/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "purchasing:read",
                        "supplier_invoice:create",
                        "supplier_invoice:validate"
                      ]}
                    >
                      <SupplierInvoiceWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/credit-notes"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "purchasing:read",
                        "supplier_credit_note:create",
                        "supplier_credit_note:validate"
                      ]}
                    >
                      <SupplierCreditNotesListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/credit-notes/new"
                  element={
                    <ProtectedRoute permission="supplier_credit_note:create">
                      <SupplierCreditNoteWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchases/credit-notes/:id"
                  element={
                    <ProtectedRoute
                      anyOf={[
                        "purchasing:read",
                        "supplier_credit_note:create",
                        "supplier_credit_note:validate"
                      ]}
                    >
                      <SupplierCreditNoteWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="purchasing/orders"
                  element={<Navigate to="/purchases/orders" replace />}
                />
                <Route
                  path="purchasing/receipts"
                  element={<Navigate to="/purchases/receipts" replace />}
                />
                <Route
                  path="purchasing/invoices"
                  element={<Navigate to="/purchases/invoices" replace />}
                />
                <Route
                  path="purchasing/credit-notes"
                  element={<Navigate to="/purchases/credit-notes" replace />}
                />
                {/* Backwards-compatible redirects from /referentials/customers* */}
                <Route path="referentials/customers" element={<LegacyCustomersListRedirect />} />
                <Route
                  path="referentials/customers/new"
                  element={<Navigate to="/referentials/clients/new" replace />}
                />
                <Route
                  path="referentials/customers/:id/edit"
                  element={<LegacyCustomerEditRedirect />}
                />
                <Route
                  path="referentials/customers/:id"
                  element={<LegacyCustomer360Redirect />}
                />
                <Route
                  path="referentials/price-lists"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "price_lists:manage"]}>
                      <PriceListsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="referentials/penalty-formulas"
                  element={
                    <ProtectedRoute anyOf={["referentials:read", "penalty_formulas:manage"]}>
                      <PenaltyFormulasPage />
                    </ProtectedRoute>
                  }
                />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster dir={dir} richColors closeButton />
        </DirectionProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
