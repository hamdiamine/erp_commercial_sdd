import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateStockAdjustmentBody,
  ListStockLevelsQuery,
  ListStockMovementsQuery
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

  createManualAdjustment = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateStockAdjustmentBody;
    const created = await this.service.createManualAdjustment(ctx, body);
    return reply.status(201).send(created);
  };
}
