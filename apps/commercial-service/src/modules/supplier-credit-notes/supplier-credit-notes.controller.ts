import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateSupplierCreditNoteBody,
  ListSupplierCreditNotesQuery,
  SupplierCreditNoteIdParams,
  UpdateSupplierCreditNoteBody
} from "./supplier-credit-notes.schema.js";
import type { SupplierCreditNotesService } from "./supplier-credit-notes.service.js";

export class SupplierCreditNotesController {
  constructor(private readonly service: SupplierCreditNotesService) {}

  list = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.list(ctx, req.query as ListSupplierCreditNotesQuery);
    return reply.status(200).send(result);
  };

  getById = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as SupplierCreditNoteIdParams;
    const result = await this.service.getById(ctx, id);
    return reply.status(200).send(result);
  };

  create = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const result = await this.service.create(ctx, req.body as CreateSupplierCreditNoteBody);
    return reply.status(201).send(result);
  };

  update = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as SupplierCreditNoteIdParams;
    const result = await this.service.update(ctx, id, req.body as UpdateSupplierCreditNoteBody);
    return reply.status(200).send(result);
  };

  validate = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as SupplierCreditNoteIdParams;
    const result = await this.service.validate(ctx, id);
    return reply.status(200).send(result);
  };

  cancel = async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as SupplierCreditNoteIdParams;
    const result = await this.service.cancel(ctx, id);
    return reply.status(200).send(result);
  };
}
