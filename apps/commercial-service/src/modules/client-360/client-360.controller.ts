import type { FastifyReply, FastifyRequest } from "fastify";
import { extractTenantContext, getHeaderString } from "../../middlewares/tenantContext.js";
import type {
  Client360AnalyticsQuery,
  Client360DashboardQuery,
  Client360Params,
  Client360StatementPdfQuery,
  Client360StatementQuery
} from "./client-360.schema.js";
import type { Client360Service } from "./client-360.service.js";

function parsePermissionsHeader(request: FastifyRequest): readonly string[] | undefined {
  const raw = getHeaderString(request, "x-user-permissions");
  if (raw === undefined) return undefined;
  return raw
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

export class Client360Controller {
  constructor(private readonly service: Client360Service) {}

  getDashboard = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as Client360Params;
    const query = request.query as Client360DashboardQuery;
    const permissions = parsePermissionsHeader(request);
    const result = await this.service.getDashboard(ctx, params.id, query, permissions);
    return reply.status(200).send(result);
  };

  getStatement = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as Client360Params;
    const query = request.query as Client360StatementQuery;
    const result = await this.service.getStatement(ctx, params.id, query);
    return reply.status(200).send(result);
  };

  getStatementPdf = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as Client360Params;
    const query = request.query as Client360StatementPdfQuery;
    const { buffer, filename } = await this.service.getStatementPdf(ctx, params.id, query);
    return reply
      .status(200)
      .header("content-type", "application/pdf")
      .header("content-disposition", `inline; filename="${filename}"`)
      .send(buffer);
  };

  getAnalytics = async (request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> => {
    const ctx = extractTenantContext(request);
    const params = request.params as Client360Params;
    const query = request.query as Client360AnalyticsQuery;
    const result = await this.service.getAnalytics(ctx, params.id, query);
    return reply.status(200).send(result);
  };
}
