import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateWarehouseBody,
  ListWarehousesQuery,
  UpdateWarehouseBody,
  UpdateWarehouseStatusBody,
  WarehouseIdParams
} from "./warehouses.schema.js";
import type { WarehousesService } from "./warehouses.service.js";

export class WarehousesController {
  constructor(private readonly service: WarehousesService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListWarehousesQuery;
    const result = await this.service.list(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as WarehouseIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateWarehouseBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as WarehouseIdParams;
    const body = request.body as UpdateWarehouseBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as WarehouseIdParams;
    const body = request.body as UpdateWarehouseStatusBody;
    const updated = await this.service.updateStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  setDefault = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as WarehouseIdParams;
    const updated = await this.service.setDefault(ctx, params.id);
    return reply.status(200).send(updated);
  };
}
