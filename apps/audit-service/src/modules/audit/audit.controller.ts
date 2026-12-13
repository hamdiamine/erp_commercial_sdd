import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type { ListAuditLogsQuery } from "./audit.schema.js";
import type { AuditService } from "./audit.service.js";

export class AuditController {
  constructor(private readonly service: AuditService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListAuditLogsQuery;
    const result = await this.service.listLogsByTenant(ctx.tenantId, query);
    return reply.status(200).send(result);
  };
}
