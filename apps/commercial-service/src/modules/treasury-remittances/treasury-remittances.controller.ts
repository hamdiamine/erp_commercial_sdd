import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  BatchClearRemittanceBody,
  CreateRemittanceBody,
  ListPortfolioQuery,
  ListRemittancesQuery,
  RemittanceIdParams,
  RemittancePdfQuery
} from "./treasury-remittances.schema.js";
import type { TreasuryRemittancesService } from "./treasury-remittances.service.js";

export class TreasuryRemittancesController {
  constructor(private readonly service: TreasuryRemittancesService) {}

  listPortfolio = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListPortfolioQuery;
    const result = await this.service.listPortfolio(ctx, query);
    return reply.status(200).send(result);
  };

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListRemittancesQuery;
    const result = await this.service.listRemittances(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as RemittanceIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateRemittanceBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as RemittanceIdParams;
    const body = request.body as CreateRemittanceBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  delete = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as RemittanceIdParams;
    await this.service.delete(ctx, params.id);
    return reply.status(204).send();
  };

  submit = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as RemittanceIdParams;
    const submitted = await this.service.submit(ctx, params.id);
    return reply.status(200).send(submitted);
  };

  revertToDraft = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as RemittanceIdParams;
    const reverted = await this.service.revertToDraft(ctx, params.id);
    return reply.status(200).send(reverted);
  };

  clearBatch = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as RemittanceIdParams;
    const body = request.body as BatchClearRemittanceBody;
    const updated = await this.service.clearBatch(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  getPdf = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as RemittanceIdParams;
    const query = request.query as RemittancePdfQuery;
    const { filename, buffer } = await this.service.getPdf(ctx, params.id, query.lang);
    return reply
      .status(200)
      .header("Content-Type", "application/pdf")
      .header("Content-Disposition", `inline; filename="${filename}"`)
      .send(buffer);
  };
}
