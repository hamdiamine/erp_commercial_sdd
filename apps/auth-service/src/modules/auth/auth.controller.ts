import type { FastifyReply, FastifyRequest } from "fastify";
import type { AuthServiceConfig } from "../../config.js";
import {
  extractTenantContext,
  getCorrelationId,
  getHeaderString
} from "../../middlewares/tenantContext.js";
import type { InternalUserIdParam, LoginRequestBody } from "./auth.schema.js";
import type { AuthService } from "./auth.service.js";

export const REFRESH_COOKIE_NAME = "refresh_token" as const;

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly config: AuthServiceConfig
  ) {}

  private setRefreshCookie(reply: FastifyReply, rawToken: string): void {
    reply.setCookie(REFRESH_COOKIE_NAME, rawToken, {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: "strict",
      path: "/api/auth",
      maxAge: this.config.refreshTokenTtlDays * 24 * 60 * 60
    });
  }

  private clearRefreshCookie(reply: FastifyReply): void {
    reply.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: "strict",
      path: "/api/auth"
    });
  }

  login = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as LoginRequestBody;
    const session = await this.service.login({
      body,
      ipAddress: request.ip || "127.0.0.1",
      userAgent: getHeaderString(request, "user-agent") ?? "unknown",
      correlationId: getCorrelationId(request)
    });

    this.setRefreshCookie(reply, session.refreshToken);

    return reply.status(200).send({
      access_token: session.accessToken,
      token_type: "Bearer",
      expires_in: session.expiresIn
    });
  };

  refresh = async (request: FastifyRequest, reply: FastifyReply) => {
    const rawCookie = request.cookies[REFRESH_COOKIE_NAME];
    try {
      const session = await this.service.refresh(rawCookie);
      this.setRefreshCookie(reply, session.refreshToken);
      return reply.status(200).send({
        access_token: session.accessToken,
        token_type: "Bearer",
        expires_in: session.expiresIn
      });
    } catch (error) {
      this.clearRefreshCookie(reply);
      throw error;
    }
  };

  logout = async (request: FastifyRequest, reply: FastifyReply) => {
    const rawCookie = request.cookies[REFRESH_COOKIE_NAME];
    await this.service.logout(rawCookie);
    this.clearRefreshCookie(reply);
    return reply.status(204).send();
  };

  me = async (request: FastifyRequest, reply: FastifyReply) => {
    const ctx = extractTenantContext(request);
    const result = await this.service.getMe(ctx.tenantId, ctx.userId);
    return reply.status(200).send(result);
  };

  internalPermissions = async (request: FastifyRequest, reply: FastifyReply) => {
    const params = request.params as InternalUserIdParam;
    const tenantId = getHeaderString(request, "x-tenant-id")!;
    const result = await this.service.getInternalUserPermissions(tenantId, params.userId);
    return reply.status(200).send(result);
  };
}
