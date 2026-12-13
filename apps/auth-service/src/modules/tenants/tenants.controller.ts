import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type { UpdateTenantRequestBody } from "./tenants.schema.js";
import type { TenantsService } from "./tenants.service.js";

export class TenantsController {
  constructor(private readonly service: TenantsService) {}

  getCurrent = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const tenant = await this.service.getCurrent(ctx.tenantId);
    return reply.status(200).send(tenant);
  };

  updateCurrent = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const body = request.body as UpdateTenantRequestBody;
    const updated = await this.service.updateCurrent(ctx.tenantId, body);
    return reply.status(200).send(updated);
  };
}
