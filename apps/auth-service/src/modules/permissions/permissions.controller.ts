import type { FastifyReply, FastifyRequest } from "fastify";
import type { PermissionsService } from "./permissions.service.js";

export class PermissionsController {
  constructor(private readonly service: PermissionsService) {}

  list = async (_request: FastifyRequest, reply: FastifyReply) => {
    const catalog = await this.service.listGroupedByModule();
    return reply.status(200).send(catalog);
  };
}
