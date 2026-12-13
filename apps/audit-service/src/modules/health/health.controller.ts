import type { FastifyReply, FastifyRequest } from "fastify";
import type { HealthService } from "./health.service.js";

export class HealthController {
  constructor(private readonly service: HealthService) {}

  getHealth = async (_request: FastifyRequest, reply: FastifyReply) => {
    const status = this.service.getStatus();
    return reply.status(200).send(status);
  };
}
