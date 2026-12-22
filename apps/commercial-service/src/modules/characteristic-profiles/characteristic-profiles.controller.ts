import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CharacteristicProfileIdParams,
  CreateCharacteristicProfileBody,
  ListCharacteristicProfilesQuery,
  ResolveCharacteristicProfileQuery,
  UpdateCharacteristicProfileBody,
  UpdateCharacteristicProfileStatusBody
} from "./characteristic-profiles.schema.js";
import type { CharacteristicProfilesService } from "./characteristic-profiles.service.js";

export class CharacteristicProfilesController {
  constructor(private readonly service: CharacteristicProfilesService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListCharacteristicProfilesQuery;
    const result = await this.service.list(ctx, query);
    return reply.status(200).send(result);
  };

  resolve = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ResolveCharacteristicProfileQuery;
    const result = await this.service.resolve(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CharacteristicProfileIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateCharacteristicProfileBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CharacteristicProfileIdParams;
    const body = request.body as UpdateCharacteristicProfileBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CharacteristicProfileIdParams;
    const body = request.body as UpdateCharacteristicProfileStatusBody;
    const updated = await this.service.updateStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };
}
