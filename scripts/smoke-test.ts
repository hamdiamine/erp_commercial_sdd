import { loadRootEnv } from "./load-env.js";

loadRootEnv();

const API_GATEWAY_PORT = process.env["API_GATEWAY_PORT"] ?? "3000";
const AUTH_SERVICE_PORT = process.env["AUTH_SERVICE_PORT"] ?? "3001";
const COMMERCIAL_SERVICE_PORT = process.env["COMMERCIAL_SERVICE_PORT"] ?? "3002";
const AUDIT_SERVICE_PORT = process.env["AUDIT_SERVICE_PORT"] ?? "3003";
const ERP_WEB_PORT = process.env["ERP_WEB_PORT"] ?? "5173";

const DEMO_EMAIL = process.env["SEED_ADMIN_EMAIL"] ?? "admin@alpha.tn";
const DEMO_PASSWORD = process.env["SEED_ADMIN_PASSWORD"] ?? "Admin1234!";
const DEMO_TAX_ID = process.env["SEED_TENANT_TAX_ID"] ?? "1234567/A/M/000";
const ERP_WEB_ORIGIN = `http://localhost:${ERP_WEB_PORT}`;

const REQUEST_TIMEOUT_MS = 5000;

interface SmokeCheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function checkHealth(service: string, port: string): Promise<SmokeCheckResult> {
  const url = `http://localhost:${port}/health`;
  try {
    const res = await fetchWithTimeout(url);
    if (!res.ok) {
      return { name: `health:${service}`, ok: false, detail: `HTTP ${String(res.status)} (${url})` };
    }
    const body = (await res.json()) as { status?: string; service?: string };
    const isOk = body.status === "ok" && body.service === service;
    return {
      name: `health:${service}`,
      ok: isOk,
      detail: isOk ? `200 OK (${url})` : `Unexpected payload: ${JSON.stringify(body)}`
    };
  } catch (error: unknown) {
    return {
      name: `health:${service}`,
      ok: false,
      detail: error instanceof Error ? error.message : String(error)
    };
  }
}

async function checkGatewayLogin(): Promise<SmokeCheckResult> {
  const url = `http://localhost:${API_GATEWAY_PORT}/api/auth/login`;
  try {
    const res = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: ERP_WEB_ORIGIN
      },
      body: JSON.stringify({
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        tenant_tax_id: DEMO_TAX_ID
      })
    });

    if (!res.ok) {
      const text = await res.text();
      return {
        name: "gateway:login",
        ok: false,
        detail: `HTTP ${String(res.status)} — ${text.slice(0, 200)}`
      };
    }

    const body = (await res.json()) as { access_token?: string };
    const setCookie = res.headers.get("set-cookie") ?? "";
    const corsOrigin = res.headers.get("access-control-allow-origin");
    const corsCredentials = res.headers.get("access-control-allow-credentials");

    const hasToken = typeof body.access_token === "string" && body.access_token.length > 0;
    const hasHttpOnlyCookie = setCookie.toLowerCase().includes("httponly");
    const hasCors = corsOrigin === ERP_WEB_ORIGIN && corsCredentials === "true";

    if (!hasToken || !hasHttpOnlyCookie || !hasCors) {
      return {
        name: "gateway:login",
        ok: false,
        detail: `Checks failed (token=${String(hasToken)}, httpOnlyCookie=${String(hasHttpOnlyCookie)}, cors=${String(hasCors)})`
      };
    }

    return {
      name: "gateway:login",
      ok: true,
      detail: `200 OK (JWT + cookie HttpOnly + CORS ${ERP_WEB_ORIGIN})`
    };
  } catch (error: unknown) {
    return {
      name: "gateway:login",
      ok: false,
      detail: error instanceof Error ? error.message : String(error)
    };
  }
}

async function checkErpWeb(): Promise<SmokeCheckResult> {
  const url = `${ERP_WEB_ORIGIN}/`;
  try {
    const res = await fetchWithTimeout(url);
    const contentType = res.headers.get("content-type") ?? "";
    const isOk = res.ok && contentType.includes("text/html");
    return {
      name: "frontend:erp-web",
      ok: isOk,
      detail: isOk
        ? `200 OK (${url})`
        : `HTTP ${String(res.status)}, content-type=${contentType || "none"}`
    };
  } catch (error: unknown) {
    return {
      name: "frontend:erp-web",
      ok: false,
      detail: error instanceof Error ? error.message : String(error)
    };
  }
}

async function main(): Promise<void> {
  console.log("[test:smoke] Vérification de la stack locale...");

  const results = await Promise.all([
    checkHealth("api-gateway", API_GATEWAY_PORT),
    checkHealth("auth-service", AUTH_SERVICE_PORT),
    checkHealth("commercial-service", COMMERCIAL_SERVICE_PORT),
    checkHealth("audit-service", AUDIT_SERVICE_PORT),
    checkGatewayLogin(),
    checkErpWeb()
  ]);

  let failed = 0;
  for (const r of results) {
    const badge = r.ok ? "PASS" : "FAIL";
    console.log(`  [${badge}] ${r.name.padEnd(26)} ${r.detail}`);
    if (!r.ok) {
      failed += 1;
    }
  }

  if (failed > 0) {
    console.error(`[test:smoke] ${String(failed)}/${String(results.length)} vérifications en échec.`);
    process.exit(1);
  }

  console.log(`[test:smoke] Toutes les vérifications (${String(results.length)}/${String(results.length)}) ont réussi.`);
}

main().catch((error: unknown) => {
  console.error("[test:smoke] Erreur inattendue :", error);
  process.exit(1);
});
