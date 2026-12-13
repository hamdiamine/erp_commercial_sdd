import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateUserRequestBody,
  ListUsersQuery,
  UpdateUserRequestBody,
  UpdateUserRolesRequestBody,
  UserIdParam
} from "./users.schema.js";
import type { UsersService } from "./users.service.js";

export class UsersController {
  constructor(private readonly service: UsersService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListUsersQuery;
    const result = await this.service.list(ctx.tenantId, query);
    return reply.status(200).send(result);
  };

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateUserRequestBody;
    const created = await this.service.create(ctx.tenantId, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const params = request.params as UserIdParam;
    const body = request.body as UpdateUserRequestBody;
    const updated = await this.service.update({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      correlationId: ctx.correlationId,
      targetUserId: params.id,
      body
    });
    return reply.status(200).send(updated);
  };

  replaceRoles = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const params = request.params as UserIdParam;
    const body = request.body as UpdateUserRolesRequestBody;
    const updated = await this.service.replaceRoles({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      correlationId: ctx.correlationId,
      targetUserId: params.id,
      body
    });
    return reply.status(200).send(updated);
  };
}
