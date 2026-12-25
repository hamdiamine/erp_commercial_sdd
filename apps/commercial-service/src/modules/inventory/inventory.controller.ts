import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateManualStockMovementBody,
  ListStockLevelsQuery,
  ListStockMovementsQuery,
  ReverseStockMovementBody,
  ReverseStockMovementParams
} from "./inventory.schema.js";
import type { InventoryService } from "./inventory.service.js";

export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  listStockLevels = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListStockLevelsQuery;
    const result = await this.service.listStockLevels(ctx, query);
    return reply.status(200).send(result);
  };

  listStockMovements = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListStockMovementsQuery;
    const result = await this.service.listStockMovements(ctx, query);
    return reply.status(200).send(result);
  };

  createManualMovement = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateManualStockMovementBody;
    const created = await this.service.createManualMovement(ctx, body);
    return reply.status(201).send(created);
  };

  reverseMovement = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as ReverseStockMovementParams;
    const body = request.body as ReverseStockMovementBody;
    const created = await this.service.reverseStockMovement(ctx, params.id, body);
    return reply.status(201).send(created);
  };
}
