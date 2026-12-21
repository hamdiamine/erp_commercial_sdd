import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateTreasuryAccountBody,
  ListTreasuryAccountsQuery,
  ListTreasuryMovementsQuery,
  TreasuryAccountIdParams,
  UpdateTreasuryAccountBody,
  UpdateTreasuryAccountStatusBody
} from "./treasury-accounts.schema.js";
import type { TreasuryAccountsService } from "./treasury-accounts.service.js";

export class TreasuryAccountsController {
  constructor(private readonly service: TreasuryAccountsService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListTreasuryAccountsQuery;
    const result = await this.service.list(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as TreasuryAccountIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateTreasuryAccountBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as TreasuryAccountIdParams;
    const body = request.body as UpdateTreasuryAccountBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as TreasuryAccountIdParams;
    const body = request.body as UpdateTreasuryAccountStatusBody;
    const updated = await this.service.updateStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  listMovements = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as TreasuryAccountIdParams;
    const query = request.query as ListTreasuryMovementsQuery;
    const result = await this.service.listMovements(ctx, params.id, query);
    return reply.status(200).send(result);
  };
}
