import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateSupplierInvoiceBody,
  ListSupplierInvoicesQuery,
  SupplierInvoiceIdParams,
  UpdateSupplierInvoiceBody
} from "./supplier-invoices.schema.js";
import type { SupplierInvoicesService } from "./supplier-invoices.service.js";

export class SupplierInvoicesController {
  constructor(private readonly service: SupplierInvoicesService) {}

  list = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.list(ctx, req.query as ListSupplierInvoicesQuery);
    return reply.status(200).send(result);
  };

  getById = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as SupplierInvoiceIdParams;
    const result = await this.service.getById(ctx, id);
    return reply.status(200).send(result);
  };

  create = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.create(ctx, req.body as CreateSupplierInvoiceBody);
    return reply.status(201).send(result);
  };

  update = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as SupplierInvoiceIdParams;
    const result = await this.service.update(ctx, id, req.body as UpdateSupplierInvoiceBody);
    return reply.status(200).send(result);
  };

  validate = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as SupplierInvoiceIdParams;
    const result = await this.service.validate(ctx, id);
    return reply.status(200).send(result);
  };

  cancel = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as SupplierInvoiceIdParams;
    const result = await this.service.cancel(ctx, id);
    return reply.status(200).send(result);
  };
}
