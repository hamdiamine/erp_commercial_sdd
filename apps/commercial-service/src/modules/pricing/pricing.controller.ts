import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  AvailablePricingArticlesQuery,
  CreatePricingBody,
  ListPricingQuery,
  OpenPricingPeriodBody,
  PricingIdParams,
  UpdatePricingStatusBody
} from "./pricing.schema.js";
import type { PricingService } from "./pricing.service.js";

export class PricingController {
  constructor(private readonly service: PricingService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListPricingQuery;
    const data = await this.service.list(ctx, query);
    return reply.status(200).send({ data });
  };

  listAvailableArticles = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as AvailablePricingArticlesQuery;
    const data = await this.service.listAvailableArticles(ctx, query);
    return reply.status(200).send({ data });
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PricingIdParams;
    const detail = await this.service.getById(ctx, params.id);
    return reply.status(200).send(detail);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreatePricingBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  listPeriods = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PricingIdParams;
    const data = await this.service.listPeriods(ctx, params.id);
    return reply.status(200).send({ data });
  };

  openPeriod = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PricingIdParams;
    const body = request.body as OpenPricingPeriodBody;
    const created = await this.service.openPeriod(ctx, params.id, body);
    return reply.status(201).send(created);
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PricingIdParams;
    const body = request.body as UpdatePricingStatusBody;
    const updated = await this.service.updateStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };
}
