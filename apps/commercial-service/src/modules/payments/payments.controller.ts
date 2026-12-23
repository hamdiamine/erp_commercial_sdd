import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  AllocatePaymentBody,
  BouncePaymentBody,
  CancelPaymentBody,
  CancelWithholdingTaxBody,
  ClearPaymentBody,
  CreatePaymentBody,
  CustomerIdParams,
  DeallocatePaymentBody,
  ListPaymentsQuery,
  PaymentAllocationIdParams,
  PaymentIdParams,
  ReceiptPdfQuery,
  RegularizePaymentBody,
  UpdateWithholdingCertificateBody
} from "./payments.schema.js";
import type { PaymentsService } from "./payments.service.js";

export class PaymentsController {
  constructor(private readonly service: PaymentsService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListPaymentsQuery;
    const result = await this.service.list(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  getCustomerUnpaidInvoices = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CustomerIdParams;
    const summary = await this.service.getCustomerUnpaidInvoices(ctx, params.customerId);
    return reply.status(200).send(summary);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreatePaymentBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  allocate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const body = request.body as AllocatePaymentBody;
    const updated = await this.service.allocate(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  deallocate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentAllocationIdParams;
    const body = request.body as DeallocatePaymentBody;
    const updated = await this.service.deallocate(ctx, params.id, params.allocationId, body);
    return reply.status(200).send(updated);
  };

  updateWithholdingCertificate = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const body = request.body as UpdateWithholdingCertificateBody;
    const updated = await this.service.updateWithholdingCertificate(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  cancelWithholdingTax = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const body = request.body as CancelWithholdingTaxBody;
    const updated = await this.service.cancelWithholdingTax(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  regularize = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const body = request.body as RegularizePaymentBody;
    const updated = await this.service.regularize(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  clear = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const body = request.body as ClearPaymentBody;
    const updated = await this.service.clear(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  bounce = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const body = request.body as BouncePaymentBody;
    const updated = await this.service.bounce(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  cancel = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const body = request.body as CancelPaymentBody;
    const cancelled = await this.service.cancel(ctx, params.id, body);
    return reply.status(200).send(cancelled);
  };

  getReceiptPdf = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PaymentIdParams;
    const query = request.query as ReceiptPdfQuery;
    const { filename, buffer } = await this.service.getReceiptPdf(ctx, params.id, query.lang);
    return reply
      .status(200)
      .header("Content-Type", "application/pdf")
      .header("Content-Disposition", `inline; filename="${filename}"`)
      .send(buffer);
  };
}
