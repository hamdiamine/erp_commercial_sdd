import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateGoodsReceiptBody,
  GoodsReceiptIdParams,
  ListGoodsReceiptsQuery,
  UpdateGoodsReceiptBody
} from "./goods-receipts.schema.js";
import type { GoodsReceiptsService } from "./goods-receipts.service.js";

export class GoodsReceiptsController {
  constructor(private readonly service: GoodsReceiptsService) {}

  list = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.list(ctx, req.query as ListGoodsReceiptsQuery);
    return reply.status(200).send(result);
  };

  getById = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as GoodsReceiptIdParams;
    const result = await this.service.getById(ctx, id);
    return reply.status(200).send(result);
  };

  create = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.create(ctx, req.body as CreateGoodsReceiptBody);
    return reply.status(201).send(result);
  };

  update = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as GoodsReceiptIdParams;
    const result = await this.service.update(ctx, id, req.body as UpdateGoodsReceiptBody);
    return reply.status(200).send(result);
  };

  validate = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as GoodsReceiptIdParams;
    const result = await this.service.validate(ctx, id);
    return reply.status(200).send(result);
  };

  cancel = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as GoodsReceiptIdParams;
    const result = await this.service.cancel(ctx, id);
    return reply.status(200).send(result);
  };
}
