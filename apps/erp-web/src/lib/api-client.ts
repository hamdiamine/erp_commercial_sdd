import type { ApiErrorResponse, AuthTokenResponse } from "./types.js";

/**
 * Access Token kept strictly in memory (NEVER localStorage or sessionStorage).
 */
let inMemoryAccessToken: string | null = null;
let pendingRefreshPromise: Promise<string | null> | null = null;
let unauthorizedHandler: (() => void) | null = null;

const API_BASE_URL = (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ?? "";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: Array<{ field: string; reason: string }> | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Array<{ field: string; reason: string }>
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

/**
 * Calls POST /api/auth/refresh using the HttpOnly refresh cookie.
 * Deduplicated with a single-flight promise so concurrent 401s trigger only one rotation.
 */
export async function silentRefreshAccessToken(): Promise<string | null> {
  if (pendingRefreshPromise) {
    return pendingRefreshPromise;
  }

  pendingRefreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: "POST",
        credentials: "include"
      });
      if (!response.ok) {
        inMemoryAccessToken = null;
        return null;
      }
      const data = (await response.json()) as AuthTokenResponse;
      inMemoryAccessToken = data.access_token;
      return data.access_token;
    } catch {
      inMemoryAccessToken = null;
      return null;
    } finally {
      pendingRefreshPromise = null;
    }
  })();

  return pendingRefreshPromise;
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  skipAuthRefresh?: boolean;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";

  const execute = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    try {
      return await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers,
        credentials: "include",
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {})
      });
    } catch {
      throw new ApiError(0, "NETWORK", "Network error");
    }
  };

  let response = await execute(inMemoryAccessToken);

  if (response.status === 401 && !options.skipAuthRefresh) {
    const refreshedToken = await silentRefreshAccessToken();
    if (refreshedToken) {
      response = await execute(refreshedToken);
    } else if (unauthorizedHandler) {
      unauthorizedHandler();
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const parsed = text.length > 0 ? (JSON.parse(text) as unknown) : undefined;

  if (!response.ok) {
    const errPayload = parsed as Partial<ApiErrorResponse> | undefined;
    throw new ApiError(
      response.status,
      errPayload?.code ?? "UNKNOWN",
      errPayload?.message ?? "Request failed",
      errPayload?.details
    );
  }

  return parsed as T;
}

export async function apiRequestBlob(path: string): Promise<Blob> {
  const execute = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    try {
      return await fetch(`${API_BASE_URL}${path}`, {
        method: "GET",
        headers,
        credentials: "include"
      });
    } catch {
      throw new ApiError(0, "NETWORK", "Network error");
    }
  };

  let response = await execute(inMemoryAccessToken);
  if (response.status === 401) {
    const refreshedToken = await silentRefreshAccessToken();
    if (refreshedToken) {
      response = await execute(refreshedToken);
    } else if (unauthorizedHandler) {
      unauthorizedHandler();
    }
  }

  if (!response.ok) {
    throw new ApiError(response.status, "UNKNOWN", "Failed to load binary document");
  }

  return response.blob();
}

export function getApiErrorTranslationKey(error: unknown): string {
  if (error instanceof ApiError) {
    return `errors:api.${error.code}`;
  }
  return "errors:api.UNKNOWN";
}
