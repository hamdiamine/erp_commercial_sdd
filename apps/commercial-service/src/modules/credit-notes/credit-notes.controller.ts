import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateCreditNoteBody,
  CreateCreditNoteFromInvoiceBody,
  ListCreditNotesQuery,
  ReopenCreditNoteSourcesBody,
  UpdateCreditNoteBody
} from "./credit-notes.schema.js";
import type { CreditNotesService } from "./credit-notes.service.js";

export class CreditNotesController {
  constructor(private readonly service: CreditNotesService) {}

  list = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const result = await this.service.list(ctx, req.query as ListCreditNotesQuery);
    return reply.status(200).send(result);
  };

  getById = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as { id: string };
    const result = await this.service.getById(ctx, id);
    return reply.status(200).send(result);
  };

  create = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const result = await this.service.create(ctx, req.body as CreateCreditNoteBody);
    return reply.status(201).send(result);
  };

  createFromInvoice = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const { invoiceId } = req.params as { invoiceId: string };
    const result = await this.service.createFromInvoice(
      ctx,
      invoiceId,
      req.body as CreateCreditNoteFromInvoiceBody
    );
    return reply.status(201).send(result);
  };

  update = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as { id: string };
    const result = await this.service.update(ctx, id, req.body as UpdateCreditNoteBody);
    return reply.status(200).send(result);
  };

  submit = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as { id: string };
    const result = await this.service.submit(ctx, id);
    return reply.status(200).send(result);
  };

  validate = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as { id: string };
    const result = await this.service.validate(ctx, id);
    return reply.status(200).send(result);
  };

  reopenSources = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as { id: string };
    const result = await this.service.reopenSources(
      ctx,
      id,
      req.body as ReopenCreditNoteSourcesBody
    );
    return reply.status(200).send(result);
  };

  pdf = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(req);
    const { id } = req.params as { id: string };
    const { lang } = req.query as { lang?: "fr" | "ar" };
    const { buffer, filename } = await this.service.generatePdf(ctx, id, lang ?? "fr");
    return reply
      .header("Content-Type", "application/pdf")
      .header("Content-Disposition", `inline; filename="${filename}"`)
      .status(200)
      .send(buffer);
  };
}
