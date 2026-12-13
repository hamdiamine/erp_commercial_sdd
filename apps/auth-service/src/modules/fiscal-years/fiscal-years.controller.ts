import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type { CreateFiscalYearRequestBody } from "./fiscal-years.schema.js";
import type { FiscalYearsService } from "./fiscal-years.service.js";

export class FiscalYearsController {
  constructor(private readonly service: FiscalYearsService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const result = await this.service.list(ctx.tenantId);
    return reply.status(200).send(result);
  };

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateFiscalYearRequestBody;
    const created = await this.service.create(ctx.tenantId, body);
    return reply.status(201).send(created);
  };
}
