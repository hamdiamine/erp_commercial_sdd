import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreatePurchaseOrderBody,
  ListPurchaseOrdersQuery,
  MotifActionBody,
  PurchaseOrderIdParams,
  UpdatePurchaseOrderBody
} from "./purchase-orders.schema.js";
import type { PurchaseOrdersService } from "./purchase-orders.service.js";

export class PurchaseOrdersController {
  constructor(private readonly service: PurchaseOrdersService) {}

  list = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.list(ctx, req.query as ListPurchaseOrdersQuery);
    return reply.status(200).send(result);
  };

  getById = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as PurchaseOrderIdParams;
    const result = await this.service.getById(ctx, id);
    return reply.status(200).send(result);
  };

  create = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.create(ctx, req.body as CreatePurchaseOrderBody);
    return reply.status(201).send(result);
  };

  update = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as PurchaseOrderIdParams;
    const result = await this.service.update(ctx, id, req.body as UpdatePurchaseOrderBody);
    return reply.status(200).send(result);
  };

  validate = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as PurchaseOrderIdParams;
    const result = await this.service.validate(ctx, id);
    return reply.status(200).send(result);
  };

  close = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as PurchaseOrderIdParams;
    const result = await this.service.close(ctx, id, req.body as MotifActionBody);
    return reply.status(200).send(result);
  };

  cancel = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as PurchaseOrderIdParams;
    const result = await this.service.cancel(ctx, id, req.body as MotifActionBody);
    return reply.status(200).send(result);
  };
}
