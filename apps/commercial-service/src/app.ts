import Fastify, { type FastifyInstance } from "fastify";
import { prisma } from "./prisma.js";
import { loadCommercialConfig, type CommercialConfig } from "./config.js";
import {
  InMemoryCommercialEventPublisher,
  KafkaCommercialEventPublisher,
  type CommercialEventPublisher
} from "./lib/kafka.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { attachCorrelationId } from "./middlewares/tenantContext.js";
import { SystemParametersController } from "./modules/system-parameters/system-parameters.controller.js";
import {
  PrismaSystemParametersRepository,
  type SystemParametersRepository
} from "./modules/system-parameters/system-parameters.repository.js";
import { registerSystemParametersRoutes } from "./modules/system-parameters/system-parameters.route.js";
import { SystemParametersService } from "./modules/system-parameters/system-parameters.service.js";
import { VocabulariesController } from "./modules/vocabularies/vocabularies.controller.js";
import {
  PrismaVocabulariesRepository,
  type VocabulariesRepository
} from "./modules/vocabularies/vocabularies.repository.js";
import { registerVocabulariesRoutes } from "./modules/vocabularies/vocabularies.route.js";
import { VocabulariesService } from "./modules/vocabularies/vocabularies.service.js";
import { SectorsController } from "./modules/sectors/sectors.controller.js";
import {
  PrismaSectorsRepository,
  type SectorsRepository
} from "./modules/sectors/sectors.repository.js";
import { registerSectorsRoutes } from "./modules/sectors/sectors.route.js";
import { SectorsService } from "./modules/sectors/sectors.service.js";
import { CatalogController } from "./modules/catalog/catalog.controller.js";
import {
  PrismaCatalogRepository,
  type CatalogRepository
} from "./modules/catalog/catalog.repository.js";
import { registerCatalogRoutes } from "./modules/catalog/catalog.route.js";
import { CatalogService } from "./modules/catalog/catalog.service.js";
import { CharacteristicProfilesController } from "./modules/characteristic-profiles/characteristic-profiles.controller.js";
import {
  PrismaCharacteristicProfilesRepository,
  type CharacteristicProfilesRepository
} from "./modules/characteristic-profiles/characteristic-profiles.repository.js";
import { registerCharacteristicProfilesRoutes } from "./modules/characteristic-profiles/characteristic-profiles.route.js";
import { CharacteristicProfilesService } from "./modules/characteristic-profiles/characteristic-profiles.service.js";
import { VatController } from "./modules/vat/vat.controller.js";
import { PrismaVatRepository, type VatRepository } from "./modules/vat/vat.repository.js";
import { registerVatRoutes } from "./modules/vat/vat.route.js";
import { VatService } from "./modules/vat/vat.service.js";
import { PricingController } from "./modules/pricing/pricing.controller.js";
import {
  PrismaPricingRepository,
  type PricingRepository
} from "./modules/pricing/pricing.repository.js";
import { registerPricingRoutes } from "./modules/pricing/pricing.route.js";
import { PricingService } from "./modules/pricing/pricing.service.js";
import { PaymentTermsController } from "./modules/payment-terms/payment-terms.controller.js";
import {
  PrismaPaymentTermsRepository,
  type PaymentTermsRepository
} from "./modules/payment-terms/payment-terms.repository.js";
import { registerPaymentTermsRoutes } from "./modules/payment-terms/payment-terms.route.js";
import { PaymentTermsService } from "./modules/payment-terms/payment-terms.service.js";
import { ReasonsDunningController } from "./modules/reasons-dunning/reasons-dunning.controller.js";
import {
  PrismaReasonsDunningRepository,
  type ReasonsDunningRepository
} from "./modules/reasons-dunning/reasons-dunning.repository.js";
import { registerReasonsDunningRoutes } from "./modules/reasons-dunning/reasons-dunning.route.js";
import { ReasonsDunningService } from "./modules/reasons-dunning/reasons-dunning.service.js";
import { CustomerCategoriesController } from "./modules/customer-categories/customer-categories.controller.js";
import {
  PrismaCustomerCategoriesRepository,
  type CustomerCategoriesRepository
} from "./modules/customer-categories/customer-categories.repository.js";
import { registerCustomerCategoriesRoutes } from "./modules/customer-categories/customer-categories.route.js";
import { CustomerCategoriesService } from "./modules/customer-categories/customer-categories.service.js";
import { CustomersController } from "./modules/customers/customers.controller.js";
import {
  PrismaCustomersRepository,
  type CustomersRepository
} from "./modules/customers/customers.repository.js";
import { registerCustomersRoutes } from "./modules/customers/customers.route.js";
import { CustomersService } from "./modules/customers/customers.service.js";
import { PriceListsController } from "./modules/price-lists/price-lists.controller.js";
import {
  PrismaPriceListsRepository,
  type PriceListsRepository
} from "./modules/price-lists/price-lists.repository.js";
import { registerPriceListsRoutes } from "./modules/price-lists/price-lists.route.js";
import { PriceListsService } from "./modules/price-lists/price-lists.service.js";
import { PenaltyFormulasController } from "./modules/penalty-formulas/penalty-formulas.controller.js";
import {
  PrismaPenaltyFormulasRepository,
  type PenaltyFormulasRepository
} from "./modules/penalty-formulas/penalty-formulas.repository.js";
import { registerPenaltyFormulasRoutes } from "./modules/penalty-formulas/penalty-formulas.route.js";
import { PenaltyFormulasService } from "./modules/penalty-formulas/penalty-formulas.service.js";
import { SalesPricingController } from "./modules/sales-pricing/sales-pricing.controller.js";
import {
  PrismaSalesPricingRepository,
  type SalesPricingRepository
} from "./modules/sales-pricing/sales-pricing.repository.js";
import { registerSalesPricingRoutes } from "./modules/sales-pricing/sales-pricing.route.js";
import { SalesPricingService } from "./modules/sales-pricing/sales-pricing.service.js";
import { QuotesController } from "./modules/quotes/quotes.controller.js";
import {
  PrismaQuotesRepository,
  type QuotesRepository
} from "./modules/quotes/quotes.repository.js";
import { registerQuotesRoutes } from "./modules/quotes/quotes.route.js";
import { QuotesService } from "./modules/quotes/quotes.service.js";
import { OrdersController } from "./modules/orders/orders.controller.js";
import {
  PrismaOrdersRepository,
  type OrdersRepository
} from "./modules/orders/orders.repository.js";
import { registerOrdersRoutes } from "./modules/orders/orders.route.js";
import { OrdersService } from "./modules/orders/orders.service.js";
import { DeliveryNotesController } from "./modules/delivery-notes/delivery-notes.controller.js";
import {
  PrismaDeliveryNotesRepository,
  type DeliveryNotesRepository
} from "./modules/delivery-notes/delivery-notes.repository.js";
import { registerDeliveryNotesRoutes } from "./modules/delivery-notes/delivery-notes.route.js";
import { DeliveryNotesService } from "./modules/delivery-notes/delivery-notes.service.js";
import { InvoicesController } from "./modules/invoices/invoices.controller.js";
import {
  PrismaInvoicesRepository,
  type InvoicesRepository
} from "./modules/invoices/invoices.repository.js";
import { registerInvoicesRoutes } from "./modules/invoices/invoices.route.js";
import { InvoicesService } from "./modules/invoices/invoices.service.js";
import { CreditNotesController } from "./modules/credit-notes/credit-notes.controller.js";
import {
  PrismaCreditNotesRepository,
  type CreditNotesRepository
} from "./modules/credit-notes/credit-notes.repository.js";
import { registerCreditNotesRoutes } from "./modules/credit-notes/credit-notes.route.js";
import { CreditNotesService } from "./modules/credit-notes/credit-notes.service.js";
import { TreasuryAccountsController } from "./modules/treasury-accounts/treasury-accounts.controller.js";
import {
  PrismaTreasuryAccountsRepository,
  type TreasuryAccountsRepository
} from "./modules/treasury-accounts/treasury-accounts.repository.js";
import { registerTreasuryAccountsRoutes } from "./modules/treasury-accounts/treasury-accounts.route.js";
import { TreasuryAccountsService } from "./modules/treasury-accounts/treasury-accounts.service.js";
import { PaymentsController } from "./modules/payments/payments.controller.js";
import {
  PrismaPaymentsRepository,
  type PaymentsRepository
} from "./modules/payments/payments.repository.js";
import { registerPaymentsRoutes } from "./modules/payments/payments.route.js";
import { PaymentsService } from "./modules/payments/payments.service.js";
import { TreasuryRemittancesController } from "./modules/treasury-remittances/treasury-remittances.controller.js";
import {
  PrismaTreasuryRemittancesRepository,
  type TreasuryRemittancesRepository
} from "./modules/treasury-remittances/treasury-remittances.repository.js";
import { registerTreasuryRemittancesRoutes } from "./modules/treasury-remittances/treasury-remittances.route.js";
import { TreasuryRemittancesService } from "./modules/treasury-remittances/treasury-remittances.service.js";
import { Client360Controller } from "./modules/client-360/client-360.controller.js";
import {
  PrismaClient360Repository,
  type Client360Repository
} from "./modules/client-360/client-360.repository.js";
import { registerClient360Routes } from "./modules/client-360/client-360.route.js";
import { Client360Service } from "./modules/client-360/client-360.service.js";
import { SuppliersController } from "./modules/suppliers/suppliers.controller.js";
import {
  PrismaSuppliersRepository,
  type SuppliersRepository
} from "./modules/suppliers/suppliers.repository.js";
import { registerSuppliersRoutes } from "./modules/suppliers/suppliers.route.js";
import { SuppliersService } from "./modules/suppliers/suppliers.service.js";
import { WarehousesController } from "./modules/warehouses/warehouses.controller.js";
import {
  PrismaWarehousesRepository,
  type WarehousesRepository
} from "./modules/warehouses/warehouses.repository.js";
import { registerWarehousesRoutes } from "./modules/warehouses/warehouses.route.js";
import { WarehousesService } from "./modules/warehouses/warehouses.service.js";
import { InventoryController } from "./modules/inventory/inventory.controller.js";
import {
  PrismaInventoryRepository,
  type InventoryRepository
} from "./modules/inventory/inventory.repository.js";
import { registerInventoryRoutes } from "./modules/inventory/inventory.route.js";
import { InventoryService } from "./modules/inventory/inventory.service.js";
import { StockTransfersController } from "./modules/stock-transfers/stock-transfers.controller.js";
import {
  PrismaStockTransfersRepository,
  type StockTransfersRepository
} from "./modules/stock-transfers/stock-transfers.repository.js";
import { registerStockTransfersRoutes } from "./modules/stock-transfers/stock-transfers.route.js";
import { StockTransfersService } from "./modules/stock-transfers/stock-transfers.service.js";
import { StockInventoriesController } from "./modules/stock-inventories/stock-inventories.controller.js";
import {
  PrismaStockInventoriesRepository,
  type StockInventoriesRepository
} from "./modules/stock-inventories/stock-inventories.repository.js";
import { registerStockInventoriesRoutes } from "./modules/stock-inventories/stock-inventories.route.js";
import { StockInventoriesService } from "./modules/stock-inventories/stock-inventories.service.js";
import { PurchaseOrdersController } from "./modules/purchase-orders/purchase-orders.controller.js";
import {
  PrismaPurchaseOrdersRepository,
  type PurchaseOrdersRepository
} from "./modules/purchase-orders/purchase-orders.repository.js";
import { registerPurchaseOrdersRoutes } from "./modules/purchase-orders/purchase-orders.route.js";
import { PurchaseOrdersService } from "./modules/purchase-orders/purchase-orders.service.js";
import { GoodsReceiptsController } from "./modules/goods-receipts/goods-receipts.controller.js";
import {
  PrismaGoodsReceiptsRepository,
  type GoodsReceiptsRepository
} from "./modules/goods-receipts/goods-receipts.repository.js";
import { registerGoodsReceiptsRoutes } from "./modules/goods-receipts/goods-receipts.route.js";
import { GoodsReceiptsService } from "./modules/goods-receipts/goods-receipts.service.js";
import { SupplierInvoicesController } from "./modules/supplier-invoices/supplier-invoices.controller.js";
import {
  PrismaSupplierInvoicesRepository,
  type SupplierInvoicesRepository
} from "./modules/supplier-invoices/supplier-invoices.repository.js";
import { registerSupplierInvoicesRoutes } from "./modules/supplier-invoices/supplier-invoices.route.js";
import { SupplierInvoicesService } from "./modules/supplier-invoices/supplier-invoices.service.js";
import { SupplierCreditNotesController } from "./modules/supplier-credit-notes/supplier-credit-notes.controller.js";
import {
  PrismaSupplierCreditNotesRepository,
  type SupplierCreditNotesRepository
} from "./modules/supplier-credit-notes/supplier-credit-notes.repository.js";
import { registerSupplierCreditNotesRoutes } from "./modules/supplier-credit-notes/supplier-credit-notes.route.js";
import { SupplierCreditNotesService } from "./modules/supplier-credit-notes/supplier-credit-notes.service.js";

export const SERVICE_NAME = "commercial-service" as const;

export interface CommercialAppDeps {
  config?: CommercialConfig;
  eventPublisher?: CommercialEventPublisher;
  systemParametersRepository?: SystemParametersRepository;
  vocabulariesRepository?: VocabulariesRepository;
  sectorsRepository?: SectorsRepository;
  catalogRepository?: CatalogRepository;
  characteristicProfilesRepository?: CharacteristicProfilesRepository;
  vatRepository?: VatRepository;
  pricingRepository?: PricingRepository;
  paymentTermsRepository?: PaymentTermsRepository;
  reasonsDunningRepository?: ReasonsDunningRepository;
  customerCategoriesRepository?: CustomerCategoriesRepository;
  customersRepository?: CustomersRepository;
  priceListsRepository?: PriceListsRepository;
  penaltyFormulasRepository?: PenaltyFormulasRepository;
  salesPricingRepository?: SalesPricingRepository;
  quotesRepository?: QuotesRepository;
  ordersRepository?: OrdersRepository;
  deliveryNotesRepository?: DeliveryNotesRepository;
  invoicesRepository?: InvoicesRepository;
  creditNotesRepository?: CreditNotesRepository;
  treasuryAccountsRepository?: TreasuryAccountsRepository;
  paymentsRepository?: PaymentsRepository;
  treasuryRemittancesRepository?: TreasuryRemittancesRepository;
  client360Repository?: Client360Repository;
  suppliersRepository?: SuppliersRepository;
  warehousesRepository?: WarehousesRepository;
  inventoryRepository?: InventoryRepository;
  stockTransfersRepository?: StockTransfersRepository;
  stockInventoriesRepository?: StockInventoriesRepository;
  purchaseOrdersRepository?: PurchaseOrdersRepository;
  goodsReceiptsRepository?: GoodsReceiptsRepository;
  supplierInvoicesRepository?: SupplierInvoicesRepository;
  supplierCreditNotesRepository?: SupplierCreditNotesRepository;
}

export function buildApp(deps: CommercialAppDeps = {}): FastifyInstance {
  const config = deps.config ?? loadCommercialConfig();
  const eventPublisher =
    deps.eventPublisher ??
    (config.enableKafka
      ? new KafkaCommercialEventPublisher(config.kafkaBrokers, config.kafkaClientId)
      : new InMemoryCommercialEventPublisher());

  const systemParametersRepository =
    deps.systemParametersRepository ?? new PrismaSystemParametersRepository(prisma);
  const vocabulariesRepository =
    deps.vocabulariesRepository ?? new PrismaVocabulariesRepository(prisma);
  const sectorsRepository =
    deps.sectorsRepository ?? new PrismaSectorsRepository(prisma);
  const catalogRepository =
    deps.catalogRepository ?? new PrismaCatalogRepository(prisma);
  const characteristicProfilesRepository =
    deps.characteristicProfilesRepository ?? new PrismaCharacteristicProfilesRepository(prisma);
  const vatRepository =
    deps.vatRepository ?? new PrismaVatRepository(prisma);
  const pricingRepository =
    deps.pricingRepository ?? new PrismaPricingRepository(prisma);
  const paymentTermsRepository =
    deps.paymentTermsRepository ?? new PrismaPaymentTermsRepository(prisma);
  const reasonsDunningRepository =
    deps.reasonsDunningRepository ?? new PrismaReasonsDunningRepository(prisma);
  const customerCategoriesRepository =
    deps.customerCategoriesRepository ?? new PrismaCustomerCategoriesRepository(prisma);
  const customersRepository =
    deps.customersRepository ?? new PrismaCustomersRepository(prisma);
  const priceListsRepository =
    deps.priceListsRepository ?? new PrismaPriceListsRepository(prisma);
  const penaltyFormulasRepository =
    deps.penaltyFormulasRepository ?? new PrismaPenaltyFormulasRepository(prisma);
  const salesPricingRepository =
    deps.salesPricingRepository ?? new PrismaSalesPricingRepository(prisma);
  const quotesRepository =
    deps.quotesRepository ?? new PrismaQuotesRepository(prisma);
  const ordersRepository =
    deps.ordersRepository ?? new PrismaOrdersRepository(prisma);
  const deliveryNotesRepository =
    deps.deliveryNotesRepository ?? new PrismaDeliveryNotesRepository(prisma);
  const invoicesRepository =
    deps.invoicesRepository ?? new PrismaInvoicesRepository(prisma);
  const creditNotesRepository =
    deps.creditNotesRepository ?? new PrismaCreditNotesRepository(prisma);
  const treasuryAccountsRepository =
    deps.treasuryAccountsRepository ?? new PrismaTreasuryAccountsRepository(prisma);
  const paymentsRepository =
    deps.paymentsRepository ?? new PrismaPaymentsRepository(prisma);
  const treasuryRemittancesRepository =
    deps.treasuryRemittancesRepository ?? new PrismaTreasuryRemittancesRepository(prisma);
  const client360Repository =
    deps.client360Repository ?? new PrismaClient360Repository(prisma);
  const suppliersRepository =
    deps.suppliersRepository ?? new PrismaSuppliersRepository(prisma);
  const warehousesRepository =
    deps.warehousesRepository ?? new PrismaWarehousesRepository(prisma);
  const inventoryRepository =
    deps.inventoryRepository ?? new PrismaInventoryRepository(prisma);
  const stockTransfersRepository =
    deps.stockTransfersRepository ?? new PrismaStockTransfersRepository(prisma);
  const stockInventoriesRepository =
    deps.stockInventoriesRepository ?? new PrismaStockInventoriesRepository(prisma);
  const purchaseOrdersRepository =
    deps.purchaseOrdersRepository ?? new PrismaPurchaseOrdersRepository(prisma);
  const goodsReceiptsRepository =
    deps.goodsReceiptsRepository ?? new PrismaGoodsReceiptsRepository(prisma);
  const supplierInvoicesRepository =
    deps.supplierInvoicesRepository ?? new PrismaSupplierInvoicesRepository(prisma);
  const supplierCreditNotesRepository =
    deps.supplierCreditNotesRepository ?? new PrismaSupplierCreditNotesRepository(prisma);

  const systemParametersService = new SystemParametersService(
    systemParametersRepository,
    eventPublisher
  );
  const systemParametersController = new SystemParametersController(systemParametersService);

  const vocabulariesService = new VocabulariesService(vocabulariesRepository, eventPublisher);
  const vocabulariesController = new VocabulariesController(vocabulariesService);

  const sectorsService = new SectorsService(sectorsRepository, eventPublisher);
  const sectorsController = new SectorsController(sectorsService);

  const characteristicProfilesService = new CharacteristicProfilesService(
    characteristicProfilesRepository,
    eventPublisher
  );
  const characteristicProfilesController = new CharacteristicProfilesController(
    characteristicProfilesService
  );

  const catalogService = new CatalogService(
    catalogRepository,
    eventPublisher,
    !deps.catalogRepository || deps.characteristicProfilesRepository
      ? characteristicProfilesService
      : undefined
  );
  const catalogController = new CatalogController(catalogService);

  const vatService = new VatService(vatRepository, eventPublisher);
  const vatController = new VatController(vatService);

  const pricingService = new PricingService(pricingRepository, eventPublisher);
  const pricingController = new PricingController(pricingService);

  const paymentTermsService = new PaymentTermsService(paymentTermsRepository, eventPublisher);
  const paymentTermsController = new PaymentTermsController(paymentTermsService);

  const reasonsDunningService = new ReasonsDunningService(reasonsDunningRepository, eventPublisher);
  const reasonsDunningController = new ReasonsDunningController(reasonsDunningService);

  const customerCategoriesService = new CustomerCategoriesService(
    customerCategoriesRepository,
    eventPublisher
  );
  const customerCategoriesController = new CustomerCategoriesController(customerCategoriesService);

  const customersService = new CustomersService(customersRepository, eventPublisher);
  const customersController = new CustomersController(customersService);

  const priceListsService = new PriceListsService(priceListsRepository, eventPublisher);
  const priceListsController = new PriceListsController(priceListsService);

  const penaltyFormulasService = new PenaltyFormulasService(
    penaltyFormulasRepository,
    eventPublisher
  );
  const penaltyFormulasController = new PenaltyFormulasController(penaltyFormulasService);

  const salesPricingService = new SalesPricingService(salesPricingRepository);
  const salesPricingController = new SalesPricingController(salesPricingService);

  const quotesService = new QuotesService(
    quotesRepository,
    salesPricingService,
    salesPricingRepository,
    eventPublisher
  );
  const quotesController = new QuotesController(quotesService);

  const inventoryService = new InventoryService(inventoryRepository, eventPublisher);
  const inventoryController = new InventoryController(inventoryService);

  const ordersService = new OrdersService(
    ordersRepository,
    salesPricingService,
    salesPricingRepository,
    eventPublisher,
    !deps.ordersRepository || deps.inventoryRepository ? inventoryService : undefined
  );
  const ordersController = new OrdersController(ordersService);

  const deliveryNotesService = new DeliveryNotesService(
    deliveryNotesRepository,
    salesPricingService,
    salesPricingRepository,
    eventPublisher,
    !deps.deliveryNotesRepository || deps.inventoryRepository ? inventoryService : undefined
  );
  const deliveryNotesController = new DeliveryNotesController(deliveryNotesService);

  const invoicesService = new InvoicesService(
    invoicesRepository,
    salesPricingService,
    salesPricingRepository,
    eventPublisher,
    !deps.invoicesRepository || deps.inventoryRepository ? inventoryService : undefined
  );
  const invoicesController = new InvoicesController(invoicesService);

  const creditNotesService = new CreditNotesService(
    creditNotesRepository,
    eventPublisher,
    !deps.creditNotesRepository || deps.inventoryRepository ? inventoryService : undefined
  );
  const creditNotesController = new CreditNotesController(creditNotesService);

  const treasuryAccountsService = new TreasuryAccountsService(
    treasuryAccountsRepository,
    eventPublisher
  );
  const treasuryAccountsController = new TreasuryAccountsController(treasuryAccountsService);

  const paymentsService = new PaymentsService(paymentsRepository, eventPublisher);
  const paymentsController = new PaymentsController(paymentsService);

  const treasuryRemittancesService = new TreasuryRemittancesService(
    treasuryRemittancesRepository,
    eventPublisher
  );
  const treasuryRemittancesController = new TreasuryRemittancesController(
    treasuryRemittancesService
  );

  const client360Service = new Client360Service(client360Repository);
  const client360Controller = new Client360Controller(client360Service);

  const suppliersService = new SuppliersService(suppliersRepository, eventPublisher);
  const suppliersController = new SuppliersController(suppliersService);

  const warehousesService = new WarehousesService(warehousesRepository, eventPublisher);
  const warehousesController = new WarehousesController(warehousesService);

  const stockTransfersService = new StockTransfersService(
    stockTransfersRepository,
    inventoryService,
    eventPublisher
  );
  const stockTransfersController = new StockTransfersController(stockTransfersService);

  const stockInventoriesService = new StockInventoriesService(
    stockInventoriesRepository,
    inventoryService,
    eventPublisher
  );
  const stockInventoriesController = new StockInventoriesController(stockInventoriesService);

  const purchaseOrdersService = new PurchaseOrdersService(
    purchaseOrdersRepository,
    eventPublisher
  );
  const purchaseOrdersController = new PurchaseOrdersController(purchaseOrdersService);

  const goodsReceiptsService = new GoodsReceiptsService(
    goodsReceiptsRepository,
    inventoryService,
    eventPublisher
  );
  const goodsReceiptsController = new GoodsReceiptsController(goodsReceiptsService);

  const supplierInvoicesService = new SupplierInvoicesService(
    supplierInvoicesRepository,
    inventoryService,
    eventPublisher
  );
  const supplierInvoicesController = new SupplierInvoicesController(supplierInvoicesService);

  const supplierCreditNotesService = new SupplierCreditNotesService(
    supplierCreditNotesRepository,
    inventoryService,
    eventPublisher
  );
  const supplierCreditNotesController = new SupplierCreditNotesController(
    supplierCreditNotesService
  );

  const app = Fastify({
    logger: false
  });

  app.addHook("preHandler", attachCorrelationId);
  app.setErrorHandler(errorHandler);

  app.get("/health", async () => {
    return {
      status: "ok",
      service: SERVICE_NAME
    };
  });

  registerSystemParametersRoutes(app, systemParametersController);
  registerVocabulariesRoutes(app, vocabulariesController);
  registerSectorsRoutes(app, sectorsController);
  registerCatalogRoutes(app, catalogController);
  registerCharacteristicProfilesRoutes(app, characteristicProfilesController);
  registerVatRoutes(app, vatController);
  registerPricingRoutes(app, pricingController);
  registerPaymentTermsRoutes(app, paymentTermsController);
  registerReasonsDunningRoutes(app, reasonsDunningController);
  registerCustomerCategoriesRoutes(app, customerCategoriesController);
  registerCustomersRoutes(app, customersController);
  registerPriceListsRoutes(app, priceListsController);
  registerPenaltyFormulasRoutes(app, penaltyFormulasController);
  registerSalesPricingRoutes(app, salesPricingController);
  registerQuotesRoutes(app, quotesController);
  registerOrdersRoutes(app, ordersController);
  registerDeliveryNotesRoutes(app, deliveryNotesController);
  registerInvoicesRoutes(app, invoicesController);
  registerCreditNotesRoutes(app, creditNotesController);
  registerTreasuryAccountsRoutes(app, treasuryAccountsController);
  registerPaymentsRoutes(app, paymentsController);
  registerTreasuryRemittancesRoutes(app, treasuryRemittancesController);
  registerClient360Routes(app, client360Controller);
  registerSuppliersRoutes(app, suppliersController);
  registerWarehousesRoutes(app, warehousesController);
  registerInventoryRoutes(app, inventoryController);
  registerStockTransfersRoutes(app, stockTransfersController);
  registerStockInventoriesRoutes(app, stockInventoriesController);
  registerPurchaseOrdersRoutes(app, purchaseOrdersController);
  registerGoodsReceiptsRoutes(app, goodsReceiptsController);
  registerSupplierInvoicesRoutes(app, supplierInvoicesController);
  registerSupplierCreditNotesRoutes(app, supplierCreditNotesController);

  app.addHook("onClose", async () => {
    await eventPublisher.disconnect();
  });

  return app;
}
