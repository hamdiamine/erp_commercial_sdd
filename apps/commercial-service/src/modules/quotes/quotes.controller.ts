import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext } from "../../middlewares/tenantContext.js";
import type {
  CreateQuoteBody,
  ListQuotesQuery,
  QuoteIdParams,
  RejectQuoteBody,
  UnlockExpiredQuoteBody,
  UpdateQuoteBody
} from "./quotes.schema.js";
import type { QuotesService } from "./quotes.service.js";

export class QuotesController {
  constructor(private readonly service: QuotesService) {}

  list = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const query = request.query as ListQuotesQuery;
    const result = await this.service.list(ctx, query);
    return reply.status(200).send(result);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as QuoteIdParams;
    const quote = await this.service.getById(ctx, params.id);
    return reply.status(200).send(quote);
  };

  create = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const body = request.body as CreateQuoteBody;
    const created = await this.service.create(ctx, body);
    return reply.status(201).send(created);
  };

  update = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as QuoteIdParams;
    const body = request.body as UpdateQuoteBody;
    const updated = await this.service.update(ctx, params.id, body);
    return reply.status(200).send(updated);
  };

  submit = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as QuoteIdParams;
    const submitted = await this.service.submit(ctx, params.id);
    return reply.status(200).send(submitted);
  };

  validate = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as QuoteIdParams;
    const validated = await this.service.validate(ctx, params.id);
    return reply.status(200).send(validated);
  };

  reject = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as QuoteIdParams;
    const body = request.body as RejectQuoteBody;
    const rejected = await this.service.reject(ctx, params.id, body);
    return reply.status(200).send(rejected);
  };

  revise = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as QuoteIdParams;
    const revised = await this.service.revise(ctx, params.id);
    return reply.status(201).send(revised);
  };

  unlockExpired = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as QuoteIdParams;
    const body = request.body as UnlockExpiredQuoteBody;
    const unlocked = await this.service.unlockExpired(ctx, params.id, body);
    return reply.status(200).send(unlocked);
  };

  pdf = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as QuoteIdParams;
    const { buffer, filename } = await this.service.generatePdf(ctx, params.id);
    return reply
      .status(200)
      .header("content-type", "application/pdf")
      .header("content-disposition", `inline; filename="${filename}"`)
      .send(buffer);
  };
}
