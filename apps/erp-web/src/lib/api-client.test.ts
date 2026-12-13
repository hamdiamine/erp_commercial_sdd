import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest, getAccessToken, setAccessToken } from "./api-client.js";
import { formatLocalizedDate } from "./format.js";

describe("erp-web api-client & localization", () => {
  afterEach(() => {
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it("performs automatic silent refresh on 401 and replays request with new in-memory token", async () => {
    setAccessToken("expired-jwt");

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "UNAUTHORIZED", message: "Expired" }), {
          status: 401,
          headers: { "content-type": "application/json" }
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: "fresh-jwt",
            token_type: "Bearer",
            expires_in: 900
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" }
        })
      );

    const data = await apiRequest<{ ok: boolean }>("/api/auth/me");
    expect(data).toEqual({ ok: true });
    expect(getAccessToken()).toBe("fresh-jwt");
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Verify refresh call used credentials: "include"
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/auth/refresh");
    expect(fetchMock.mock.calls[1]?.[1]?.credentials).toBe("include");
  });

  it("formats dates in fr and ar using Western Latin digits (0-9)", () => {
    const fr = formatLocalizedDate("2026-01-15", "fr");
    const ar = formatLocalizedDate("2026-01-15", "ar");
    expect(fr).toMatch(/15\/01\/2026/);
    expect(ar).toMatch(/[0-9]/);
    expect(ar).not.toMatch(/[٠-٩]/);
  });
});
