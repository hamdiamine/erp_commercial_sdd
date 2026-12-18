import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type { ResolveSalesPricingBody } from "./sales-pricing.schema.js";
import type { SalesPricingService } from "./sales-pricing.service.js";

export class SalesPricingController {
  constructor(private readonly service: SalesPricingService) {}

  resolve = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as ResolveSalesPricingBody;
    const result = await this.service.resolve(ctx, body);
    return reply.status(200).send(result);
  };
}
