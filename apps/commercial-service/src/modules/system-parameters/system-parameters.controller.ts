import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  ListSystemParametersQuery,
  SystemParameterIdParams,
  UpdateSystemParameterBody
} from "./system-parameters.schema.js";
import type { SystemParametersService } from "./system-parameters.service.js";

export class SystemParametersController {
  constructor(private readonly service: SystemParametersService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListSystemParametersQuery;
    const data = await this.service.list(ctx, query);
    return reply.status(200).send({ data });
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as SystemParameterIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  updateValue = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as SystemParameterIdParams;
    const body = request.body as UpdateSystemParameterBody;
    const updated = await this.service.updateValue(ctx, params.id, body);
    return reply.status(200).send(updated);
  };
}
