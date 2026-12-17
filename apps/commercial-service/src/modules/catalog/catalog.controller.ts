import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CatalogIdParams,
  CatalogTreeQuery,
  CreateFamilyBody,
  CreateItemBody,
  CreateSubFamilyBody,
  ListFamiliesQuery,
  ListItemsQuery,
  ListSubFamiliesQuery,
  UpdateActiveStatusBody,
  UpdateFamilyBody,
  UpdateItemBody,
  UpdateItemStatusBody,
  UpdateSubFamilyBody
} from "./catalog.schema.js";
import type { CatalogService } from "./catalog.service.js";

export class CatalogController {
  constructor(private readonly service: CatalogService) {}

  getTree = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as CatalogTreeQuery;
    const data = await this.service.getTree(ctx, query);
    return reply.status(200).send({ data });
  };

  // Families
  listFamilies = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListFamiliesQuery;
    const data = await this.service.listFamilies(ctx, query);
    return reply.status(200).send({ data });
  };

  getFamilyById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const item = await this.service.getFamilyById(ctx, params.id);
    return reply.status(200).send(item);
  };

  createFamily = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateFamilyBody;
    const created = await this.service.createFamily(ctx, body);
    return reply.status(201).send(created);
  };

  updateFamily = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const body = request.body as UpdateFamilyBody;
    const updated = await this.service.updateFamily(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateFamilyStatus = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const body = request.body as UpdateActiveStatusBody;
    const updated = await this.service.updateFamilyStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  // Sub-Families
  listSubFamilies = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListSubFamiliesQuery;
    const data = await this.service.listSubFamilies(ctx, query);
    return reply.status(200).send({ data });
  };

  getSubFamilyById = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const item = await this.service.getSubFamilyById(ctx, params.id);
    return reply.status(200).send(item);
  };

  createSubFamily = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateSubFamilyBody;
    const created = await this.service.createSubFamily(ctx, body);
    return reply.status(201).send(created);
  };

  updateSubFamily = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const body = request.body as UpdateSubFamilyBody;
    const updated = await this.service.updateSubFamily(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateSubFamilyStatus = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const body = request.body as UpdateActiveStatusBody;
    const updated = await this.service.updateSubFamilyStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  // Items
  listItems = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListItemsQuery;
    const data = await this.service.listItems(ctx, query);
    return reply.status(200).send({ data });
  };

  getItemById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const item = await this.service.getItemById(ctx, params.id);
    return reply.status(200).send(item);
  };

  createItem = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateItemBody;
    const created = await this.service.createItem(ctx, body);
    return reply.status(201).send(created);
  };

  updateItem = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const body = request.body as UpdateItemBody;
    const updated = await this.service.updateItem(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  updateItemStatus = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as CatalogIdParams;
    const body = request.body as UpdateItemStatusBody;
    const updated = await this.service.updateItemStatus(ctx, params.id, body);
    return reply.status(200).send(updated);
  };
}
