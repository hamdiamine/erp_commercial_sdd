import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateCustomerCategoryBody,
  CustomerCategoryIdParams,
  ListCustomerCategoriesQuery,
  UpdateCustomerCategoryBody,
  UpdateCustomerCategoryStatusBody
} from "./customer-categories.schema.js";
import type { CustomerCategoriesService } from "./customer-categories.service.js";

export class CustomerCategoriesController {
  constructor(private readonly service: CustomerCategoriesService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListCustomerCategoriesQuery;
    const data = await this.service.list(ctx, query);
    return reply.status(200).send({ data });
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CustomerCategoryIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateCustomerCategoryBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CustomerCategoryIdParams;
    const body = request.body as UpdateCustomerCategoryBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CustomerCategoryIdParams;
    const body = request.body as UpdateCustomerCategoryStatusBody;
    const updated = await this.service.updateStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };
}
