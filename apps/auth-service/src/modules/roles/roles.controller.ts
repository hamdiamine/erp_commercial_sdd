import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateRoleRequestBody,
  RoleIdParam,
  UpdateRolePermissionsRequestBody,
  UpdateRoleRequestBody
} from "./roles.schema.js";
import type { RolesService } from "./roles.service.js";

export class RolesController {
  constructor(private readonly service: RolesService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const result = await this.service.list(ctx.tenantId);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const params = request.params as RoleIdParam;
    const role = await this.service.getById(ctx.tenantId, params.id);
    return reply.status(200).send(role);
  };

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateRoleRequestBody;
    const created = await this.service.create(ctx.tenantId, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const params = request.params as RoleIdParam;
    const body = request.body as UpdateRoleRequestBody;
    const updated = await this.service.update(ctx.tenantId, params.id, body);
    return reply.status(200).send(updated);
  };

  replacePermissions = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const params = request.params as RoleIdParam;
    const body = request.body as UpdateRolePermissionsRequestBody;
    const updated = await this.service.replacePermissions({
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      correlationId: ctx.correlationId,
      roleId: params.id,
      body
    });
    return reply.status(200).send(updated);
  };

  delete = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const params = request.params as RoleIdParam;
    await this.service.delete(ctx.tenantId, params.id);
    return reply.status(204).send();
  };
}
