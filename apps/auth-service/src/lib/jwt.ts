import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

export interface MinimalJwtClaims {
  sub: string;
  tenant_id: string;
  roles: string[];
  jti: string;
  iat: number;
  exp: number;
}

/**
 * Signs a minimalist Access Token JWT containing ONLY:
 * { sub, tenant_id, roles, jti, iat, exp }.
 * Never includes permissions[].
 */
export async function signMinimalAccessToken(
  input: {
    userId: string;
    tenantId: string;
    roles: string[];
  },
  secret: string,
  ttlSeconds: number
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  const jti = crypto.randomUUID();
  const nowSeconds = Math.floor(Date.now() / 1000);

  return new SignJWT({
    tenant_id: input.tenantId,
    roles: input.roles
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(input.userId)
    .setJti(jti)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + ttlSeconds)
    .sign(key);
}

export async function verifyMinimalAccessToken(
  token: string,
  secret: string
): Promise<MinimalJwtClaims> {
  const key = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, key, {
    algorithms: ["HS256"]
  });

  if (
    typeof payload.sub !== "string" ||
    typeof payload["tenant_id"] !== "string" ||
    !Array.isArray(payload["roles"]) ||
    typeof payload.jti !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    throw new Error("Invalid JWT payload structure");
  }

  return {
    sub: payload.sub,
    tenant_id: payload["tenant_id"],
    roles: payload["roles"].filter((r): r is string => typeof r === "string"),
    jti: payload.jti,
    iat: payload.iat,
    exp: payload.exp
  };
}
