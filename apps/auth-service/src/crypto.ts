import argon2 from "argon2";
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

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1
  });
}

export async function verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainPassword);
  } catch {
    return false;
  }
}

export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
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
