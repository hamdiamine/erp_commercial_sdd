import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CloseOrCancelOrderBody,
  ConvertQuoteToOrderBody,
  CreateOrderBody,
  FromQuoteParams,
  ListOrdersQuery,
  OrderIdParams,
  UnblockOrderBody,
  UpdateOrderBody,
  ValidateCancelOrderBody
} from "./orders.schema.js";
import type { OrdersService } from "./orders.service.js";

export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListOrdersQuery;
    const result = await this.service.list(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as OrderIdParams;
    const order = await this.service.getById(ctx, params.id);
    return reply.status(200).send(order);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateOrderBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  createFromQuote = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as Partial<FromQuoteParams & OrderIdParams>;
    const quoteId = params.quoteId ?? params.id!;
    const body = request.body as ConvertQuoteToOrderBody;
    const created = await this.service.createFromQuote(ctx, quoteId, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as OrderIdParams;
    const body = request.body as UpdateOrderBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  unblock = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as OrderIdParams;
    const body = request.body as UnblockOrderBody;
    const updated = await this.service.unblock(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  close = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as OrderIdParams;
    const body = request.body as CloseOrCancelOrderBody;
    const updated = await this.service.close(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  requestCancel = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as OrderIdParams;
    const body = request.body as CloseOrCancelOrderBody;
    const updated = await this.service.requestCancel(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  validateCancel = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as OrderIdParams;
    const body = request.body as ValidateCancelOrderBody;
    const updated = await this.service.validateCancel(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  pdf = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as OrderIdParams;
    const { buffer, filename } = await this.service.generatePdf(ctx, params.id);
    return reply
      .status(200)
      .header("content-type", "application/pdf")
      .header("content-disposition", `inline; filename="${filename}"`)
      .send(buffer);
  };
}
