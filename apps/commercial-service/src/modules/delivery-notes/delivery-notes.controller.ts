import type { FastifyReply, FastifyRequest } from "fastify";
import { generateDeliveryNotePdfBuffer } from "../../lib/delivery-note-pdf.js";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CancelDeliveryNoteBody,
  CreateDeliveryNoteBody,
  CreateDeliveryNoteFromOrderBody,
  DeliveryNoteFromOrderParams,
  DeliveryNoteIdParams,
  DeliveryNotePdfQuery,
  ListDeliverableLinesQuery,
  ListDeliveryNotesQuery,
  UpdateDeliveryNoteBody
} from "./delivery-notes.schema.js";
import type { DeliveryNotesService } from "./delivery-notes.service.js";

export class DeliveryNotesController {
  constructor(private readonly service: DeliveryNotesService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = request.query as ListDeliveryNotesQuery;
    const result = await this.service.list(extractTenantContext(request), query);
    return reply.status(200).send(result);
  };

  listDeliverableLines = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = request.query as ListDeliverableLinesQuery;
    const clientId = query.clientId ?? query.client_id ?? "";
    const result = await this.service.listDeliverableLines(extractTenantContext(request), clientId);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as DeliveryNoteIdParams;
    const item = await this.service.getById(extractTenantContext(request), id);
    return reply.status(200).send(item);
  };

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as CreateDeliveryNoteBody;
    const created = await this.service.create(extractTenantContext(request), body);
    return reply.status(201).send(created);
  };

  createFromOrder = async (request: FastifyRequest, reply: FastifyReply) => {
    const params = request.params as Partial<DeliveryNoteFromOrderParams & DeliveryNoteIdParams>;
    const orderId = params.orderId ?? params.id ?? "";
    const body = (request.body ?? undefined) as CreateDeliveryNoteFromOrderBody;
    const created = await this.service.createFromOrder(extractTenantContext(request), orderId, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as DeliveryNoteIdParams;
    const body = request.body as UpdateDeliveryNoteBody;
    const updated = await this.service.update(extractTenantContext(request), id, body);
    return reply.status(200).send(updated);
  };

  validate = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as DeliveryNoteIdParams;
    const validated = await this.service.validate(extractTenantContext(request), id);
    return reply.status(200).send(validated);
  };

  cancel = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as DeliveryNoteIdParams;
    const body = request.body as CancelDeliveryNoteBody;
    const cancelled = await this.service.cancel(extractTenantContext(request), id, body);
    return reply.status(200).send(cancelled);
  };

  pdf = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = request.params as DeliveryNoteIdParams;
    const query = request.query as DeliveryNotePdfQuery;
    const bl = await this.service.getById(extractTenantContext(request), id);
    const valued = query.valued !== undefined ? query.valued : bl.imprimer_valorise;
    const buffer = await generateDeliveryNotePdfBuffer(bl, {
      lang: query.lang,
      valued
    });
    const safeFilename = bl.numero_bl.replace(/[^a-zA-Z0-9_-]/g, "_");
    return reply
      .header("content-type", "application/pdf")
      .header("content-disposition", `inline; filename="${safeFilename}.pdf"`)
      .status(200)
      .send(buffer);
  };
}
