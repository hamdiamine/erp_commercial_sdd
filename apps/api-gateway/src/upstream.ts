import type { CachedUserPermissions } from "./rbac-cache.js";

export interface UpstreamForwardRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

export interface UpstreamForwardResponse {
  statusCode: number;
  headers: Record<string, string | string[]>;
  body: string | Buffer;
}

export interface UpstreamClient {
  fetchUserPermissions(
    tenantId: string,
    userId: string,
    correlationId: string
  ): Promise<CachedUserPermissions | null>;
  forwardToAuthService(req: UpstreamForwardRequest): Promise<UpstreamForwardResponse>;
  forwardToCommercialService?(req: UpstreamForwardRequest): Promise<UpstreamForwardResponse>;
}

export class HttpUpstreamClient implements UpstreamClient {
  constructor(
    private readonly authServiceUrl: string,
    private readonly internalApiSecret: string,
    private readonly commercialServiceUrl = "http://localhost:3002"
  ) {}

  async fetchUserPermissions(
    tenantId: string,
    userId: string,
    correlationId: string
  ): Promise<CachedUserPermissions | null> {
    const res = await fetch(
      `${this.authServiceUrl}/internal/users/${encodeURIComponent(userId)}/permissions`,
      {
        method: "GET",
        headers: {
          "x-internal-secret": this.internalApiSecret,
          "x-tenant-id": tenantId,
          "x-correlation-id": correlationId
        }
      }
    );

    if (res.status === 404) {
      return null;
    }

    if (!res.ok) {
      throw new Error(`Upstream permissions fetch failed with status ${res.status}`);
    }

    const data = (await res.json()) as {
      is_active: boolean;
      permissions: string[];
    };

    return {
      is_active: data.is_active,
      permissions: data.permissions
    };
  }

  async forwardToAuthService(req: UpstreamForwardRequest): Promise<UpstreamForwardResponse> {
    return this.forwardToBaseUrl(this.authServiceUrl, req);
  }

  async forwardToCommercialService(req: UpstreamForwardRequest): Promise<UpstreamForwardResponse> {
    return this.forwardToBaseUrl(this.commercialServiceUrl, req);
  }

  private async forwardToBaseUrl(
    baseUrl: string,
    req: UpstreamForwardRequest
  ): Promise<UpstreamForwardResponse> {
    const init: RequestInit = {
      method: req.method,
      headers: req.headers
    };

    if (req.body !== undefined && req.method !== "GET" && req.method !== "HEAD") {
      init.body = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
      if (!req.headers["content-type"]) {
        req.headers["content-type"] = "application/json";
      }
    }

    const res = await fetch(`${baseUrl}${req.url}`, init);

    const responseHeaders: Record<string, string | string[]> = {};
    const contentType = res.headers.get("content-type");
    if (contentType) {
      responseHeaders["content-type"] = contentType;
    }
    const contentDisposition = res.headers.get("content-disposition");
    if (contentDisposition) {
      responseHeaders["content-disposition"] = contentDisposition;
    }

    const isBinary =
      contentType !== null &&
      (contentType.includes("application/pdf") || contentType.includes("application/octet-stream"));
    const body = isBinary ? Buffer.from(await res.arrayBuffer()) : await res.text();

    const setCookies =
      typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    if (setCookies.length > 0) {
      responseHeaders["set-cookie"] = setCookies;
    } else {
      const singleSetCookie = res.headers.get("set-cookie");
      if (singleSetCookie) {
        responseHeaders["set-cookie"] = singleSetCookie;
      }
    }

    return {
      statusCode: res.status,
      headers: responseHeaders,
      body
    };
  }
}
