import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreatePriceListBody,
  DuplicatePriceListBody,
  ListPriceListsQuery,
  PriceListIdParams,
  ResolvePriceBody,
  UpdatePriceListBody
} from "./price-lists.schema.js";
import type { PriceListsService } from "./price-lists.service.js";

export class PriceListsController {
  constructor(private readonly service: PriceListsService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListPriceListsQuery;
    const data = await this.service.list(ctx, query);
    return reply.status(200).send({ data });
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PriceListIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreatePriceListBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PriceListIdParams;
    const body = request.body as UpdatePriceListBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  activate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PriceListIdParams;
    const updated = await this.service.activate(ctx, params.id);
    return reply.status(200).send(updated);
  };

  archive = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PriceListIdParams;
    const updated = await this.service.archive(ctx, params.id);
    return reply.status(200).send(updated);
  };

  duplicate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PriceListIdParams;
    const body = request.body as DuplicatePriceListBody;
    const created = await this.service.duplicate(ctx, params.id, body);
    return reply.status(201).send(created);
  };

  resolve = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as ResolvePriceBody;
    const resolved = await this.service.resolve(ctx, body);
    return reply.status(200).send(resolved);
  };
}
