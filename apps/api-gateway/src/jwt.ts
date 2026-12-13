import { jwtVerify } from "jose";

export interface VerifiedJwt {
  sub: string;
  tenant_id: string;
  roles: string[];
  jti: string;
  iat: number;
  exp: number;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function verifyGatewayJwt(token: string, secret: string): Promise<VerifiedJwt> {
  const key = new TextEncoder().encode(secret);
  const { payload } = await jwtVerify(token, key, {
    algorithms: ["HS256"]
  });

  if (
    typeof payload.sub !== "string" ||
    !UUID_REGEX.test(payload.sub) ||
    typeof payload["tenant_id"] !== "string" ||
    !UUID_REGEX.test(payload["tenant_id"]) ||
    !Array.isArray(payload["roles"]) ||
    typeof payload.jti !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    throw new Error("Malformed minimal JWT claims");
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
