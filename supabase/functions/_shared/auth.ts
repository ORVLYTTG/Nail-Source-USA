import { createLocalJWKSet, errors as joseErrors, jwtVerify } from "npm:jose@6.1.3";
import { ApiError } from "./http.ts";
import type { Capability, ServiceAssertion, UserAuthenticator } from "./types.ts";

function envKey(jsonName: string, legacyName: string): string {
  const direct = Deno.env.get(legacyName);
  if (direct) return direct;
  const json = Deno.env.get(jsonName);
  if (!json) throw new Error(`Missing ${jsonName} or ${legacyName}`);
  const keys = JSON.parse(json) as Record<string, string>;
  const key = keys.default ?? Object.values(keys)[0];
  if (!key) throw new Error(`${jsonName} contains no keys`);
  return key;
}

export function createUserAuthenticator(fetcher: typeof fetch = fetch): UserAuthenticator {
  return {
    async authenticate(request) {
      const authorization = request.headers.get("authorization");
      if (!authorization?.startsWith("Bearer ")) throw new ApiError(401, "unauthenticated", "Authentication required");
      const url = Deno.env.get("SUPABASE_URL");
      if (!url) throw new Error("Missing SUPABASE_URL");
      const response = await fetcher(`${url}/auth/v1/user`, {
        headers: { authorization, apikey: envKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY") },
      });
      if (!response.ok) throw new ApiError(401, "unauthenticated", "Invalid access token");
      const user = await response.json() as { id?: string };
      if (!user.id) throw new ApiError(401, "unauthenticated", "Invalid access token");
      return { id: user.id };
    },
  };
}

function bearer(request: Request): string {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) throw new ApiError(401, "unauthenticated", "Signed service assertion required");
  return header.slice(7);
}

type AssertionEnvironment = { issuer: string; audience: string; jwks: string; label: string };

export async function verifyServiceAssertion(
  request: Request,
  now = new Date(),
  environment: AssertionEnvironment = {
    issuer: "MARK_LEE_ASSERTION_ISSUER",
    audience: "MARK_LEE_ASSERTION_AUDIENCE",
    jwks: "MARK_LEE_ASSERTION_JWKS",
    label: "Mark & Lee",
  },
): Promise<ServiceAssertion> {
  const issuer = Deno.env.get(environment.issuer);
  const audience = Deno.env.get(environment.audience);
  const rawJwks = Deno.env.get(environment.jwks);
  if (!issuer || !audience || !rawJwks) throw new Error(`${environment.label} assertion verifier is not configured`);
  try {
    const jwks = createLocalJWKSet(JSON.parse(rawJwks));
    const { payload } = await jwtVerify(bearer(request), jwks, {
      algorithms: ["ES256", "RS256"],
      issuer,
      audience,
      currentDate: now,
      clockTolerance: 5,
      maxTokenAge: "5 minutes",
      requiredClaims: ["sub", "jti", "iat", "exp"],
    });
    const capabilities = payload.capabilities;
    const businessRefs = payload.business_refs;
    if (!Array.isArray(capabilities) || !capabilities.every((item) => typeof item === "string")) {
      throw new ApiError(401, "invalid_capability", "Invalid capability claim");
    }
    if (!Array.isArray(businessRefs) || !businessRefs.every((item) => typeof item === "string")) {
      throw new ApiError(401, "account_scope_forbidden", "Invalid business scope claim");
    }
    if (!payload.sub || !payload.jti || !payload.iat || !payload.exp) {
      throw new ApiError(401, "unauthenticated", "Incomplete service assertion");
    }
    if (payload.exp - payload.iat > 300) {
      throw new ApiError(401, "assertion_lifetime_invalid", "Assertion lifetime exceeds five minutes");
    }
    return {
      issuer: String(payload.iss),
      audience,
      subject: payload.sub,
      jti: payload.jti,
      issuedAt: payload.iat,
      expiresAt: payload.exp,
      notBefore: payload.nbf,
      capabilities: capabilities as Capability[],
      businessRefs,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof joseErrors.JWTExpired) {
      throw new ApiError(401, "assertion_expired", "Service assertion expired");
    }
    if (error instanceof joseErrors.JWTClaimValidationFailed && error.claim === "nbf") {
      throw new ApiError(401, "assertion_not_active", "Service assertion is not active");
    }
    throw new ApiError(401, "unauthenticated", "Invalid service assertion");
  }
}
