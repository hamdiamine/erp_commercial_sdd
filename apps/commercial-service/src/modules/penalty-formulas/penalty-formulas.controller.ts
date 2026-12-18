import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreatePenaltyFormulaBody,
  ListPenaltyFormulasQuery,
  PenaltyFormulaIdParams,
  SimulatePenaltyFormulaBody,
  UpdatePenaltyFormulaBody,
  UpdatePenaltyFormulaStatusBody
} from "./penalty-formulas.schema.js";
import type { PenaltyFormulasService } from "./penalty-formulas.service.js";

export class PenaltyFormulasController {
  constructor(private readonly service: PenaltyFormulasService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListPenaltyFormulasQuery;
    const data = await this.service.list(ctx, query);
    return reply.status(200).send({ data });
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PenaltyFormulaIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreatePenaltyFormulaBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PenaltyFormulaIdParams;
    const body = request.body as UpdatePenaltyFormulaBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as PenaltyFormulaIdParams;
    const body = request.body as UpdatePenaltyFormulaStatusBody;
    const updated = await this.service.updateStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  simulate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    // Ensure tenant context is validated by preHandler
    extractTenantContext(request);
    const body = request.body as SimulatePenaltyFormulaBody;
    const result = this.service.simulate(body);
    return reply.status(200).send(result);
  };
}
