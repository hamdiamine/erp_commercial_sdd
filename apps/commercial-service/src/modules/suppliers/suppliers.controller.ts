import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateSupplierBody,
  ListSuppliersQuery,
  SupplierIdParams,
  UpdateSupplierBody,
  UpdateSupplierStatusBody
} from "./suppliers.schema.js";
import type { SuppliersService } from "./suppliers.service.js";

export class SuppliersController {
  constructor(private readonly service: SuppliersService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListSuppliersQuery;
    const result = await this.service.list(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as SupplierIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateSupplierBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as SupplierIdParams;
    const body = request.body as UpdateSupplierBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as SupplierIdParams;
    const body = request.body as UpdateSupplierStatusBody;
    const updated = await this.service.updateStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };
}
