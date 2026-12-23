import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CancelValidationBody,
  CreateInvoiceBody,
  CreateInvoiceFromDeliveryNotesBody,
  CreateInvoiceFromOrderBody,
  CreateInvoiceFromQuoteBody,
  FromOrderParams,
  FromQuoteParams,
  InvoiceIdParams,
  InvoicePdfQuery,
  ListInvoicesQuery,
  UpdateInvoiceBody
} from "./invoices.schema.js";
import type { InvoicesService } from "./invoices.service.js";

export class InvoicesController {
  constructor(private readonly service: InvoicesService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListInvoicesQuery;
    const result = await this.service.list(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as InvoiceIdParams;
    const invoice = await this.service.getById(ctx, params.id);
    return reply.status(200).send(invoice);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateInvoiceBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  createFromQuote = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as FromQuoteParams;
    const body = request.body as CreateInvoiceFromQuoteBody;
    const created = await this.service.createFromQuote(ctx, params.quoteId, body);
    return reply.status(201).send(created);
  };

  createFromOrder = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as Partial<FromOrderParams & InvoiceIdParams>;
    const orderId = params.orderId ?? params.id!;
    const body = request.body as CreateInvoiceFromOrderBody;
    const created = await this.service.createFromOrder(ctx, orderId, body);
    return reply.status(201).send(created);
  };

  createFromDeliveryNotes = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateInvoiceFromDeliveryNotesBody;
    const created = await this.service.createFromDeliveryNotes(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as InvoiceIdParams;
    const body = request.body as UpdateInvoiceBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  duplicate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as InvoiceIdParams;
    const duplicated = await this.service.duplicate(ctx, params.id);
    return reply.status(201).send(duplicated);
  };

  submit = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as InvoiceIdParams;
    const updated = await this.service.submit(ctx, params.id);
    return reply.status(200).send(updated);
  };

  validate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as InvoiceIdParams;
    const updated = await this.service.validate(ctx, params.id);
    return reply.status(200).send(updated);
  };

  cancelValidation = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as InvoiceIdParams;
    const body = request.body as CancelValidationBody;
    const updated = await this.service.cancelValidation(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  pdf = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as InvoiceIdParams;
    const query = request.query as InvoicePdfQuery;
    const { buffer, filename } = await this.service.generatePdf(ctx, params.id, query.lang);
    return reply
      .status(200)
      .header("content-type", "application/pdf")
      .header("content-disposition", `inline; filename="${filename}"`)
      .send(buffer);
  };
}
