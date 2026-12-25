import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CancelStockInventoryBody,
  CreateStockInventoryBody,
  ListStockInventoriesQuery,
  StockInventoryIdParams,
  UpdateInventoryCountsBody
} from "./stock-inventories.schema.js";
import type { StockInventoriesService } from "./stock-inventories.service.js";

export class StockInventoriesController {
  constructor(private readonly service: StockInventoriesService) {}

  list = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.list(ctx, req.query as ListStockInventoriesQuery);
    return reply.status(200).send(result);
  };

  getById = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as StockInventoryIdParams;
    const result = await this.service.getById(ctx, id);
    return reply.status(200).send(result);
  };

  create = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.create(ctx, req.body as CreateStockInventoryBody);
    return reply.status(201).send(result);
  };

  updateCounts = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as StockInventoryIdParams;
    const result = await this.service.updateCounts(
      ctx,
      id,
      req.body as UpdateInventoryCountsBody
    );
    return reply.status(200).send(result);
  };

  validate = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as StockInventoryIdParams;
    const result = await this.service.validate(ctx, id);
    return reply.status(200).send(result);
  };

  cancel = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as StockInventoryIdParams;
    const result = await this.service.cancel(ctx, id, req.body as CancelStockInventoryBody);
    return reply.status(200).send(result);
  };
}
