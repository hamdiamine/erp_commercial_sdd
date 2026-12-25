import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CancelStockTransferBody,
  CreateStockTransferBody,
  ListStockTransfersQuery,
  StockTransferIdParams,
  UpdateStockTransferBody
} from "./stock-transfers.schema.js";
import type { StockTransfersService } from "./stock-transfers.service.js";

export class StockTransfersController {
  constructor(private readonly service: StockTransfersService) {}

  list = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.list(ctx, req.query as ListStockTransfersQuery);
    return reply.status(200).send(result);
  };

  getById = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as StockTransferIdParams;
    const result = await this.service.getById(ctx, id);
    return reply.status(200).send(result);
  };

  create = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.create(ctx, req.body as CreateStockTransferBody);
    return reply.status(201).send(result);
  };

  update = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as StockTransferIdParams;
    const result = await this.service.update(ctx, id, req.body as UpdateStockTransferBody);
    return reply.status(200).send(result);
  };

  validate = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as StockTransferIdParams;
    const result = await this.service.validate(ctx, id);
    return reply.status(200).send(result);
  };

  cancel = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as StockTransferIdParams;
    const result = await this.service.cancel(ctx, id, req.body as CancelStockTransferBody);
    return reply.status(200).send(result);
  };
}
