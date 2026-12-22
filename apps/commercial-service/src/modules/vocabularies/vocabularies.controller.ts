import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  AssociateVocabularyChildrenBody,
  CreateVocabularyBody,
  ListVocabulariesQuery,
  ListVocabularyChildrenQuery,
  UpdateVocabularyBody,
  UpdateVocabularyStatusBody,
  VocabularyChildParams,
  VocabularyIdParams
} from "./vocabularies.schema.js";
import type { VocabulariesService } from "./vocabularies.service.js";

export class VocabulariesController {
  constructor(private readonly service: VocabulariesService) {}

  listTypes = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const data = await this.service.listTypes(ctx);
    return reply.status(200).send({ data });
  };

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListVocabulariesQuery;
    const data = await this.service.list(ctx, query);
    return reply.status(200).send({ data });
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as VocabularyIdParams;
    const item = await this.service.getById(ctx, params.id);
    return reply.status(200).send(item);
  };

  listChildren = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as VocabularyIdParams;
    const query = (request.query ?? {}) as ListVocabularyChildrenQuery;
    const data = await this.service.listChildren(ctx, params.id, query);
    return reply.status(200).send({ data });
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateVocabularyBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  associateChildren = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as VocabularyIdParams;
    const body = request.body as AssociateVocabularyChildrenBody;
    const data = await this.service.associateChildren(ctx, params.id, body);
    return reply.status(201).send({ data });
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as VocabularyIdParams;
    const body = request.body as UpdateVocabularyBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as VocabularyIdParams;
    const body = request.body as UpdateVocabularyStatusBody;
    const updated = await this.service.updateStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  dissociateChild = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as VocabularyChildParams;
    await this.service.dissociateChild(ctx, params.id, params.childId);
    return reply.status(204).send();
  };
}
