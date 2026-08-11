import { exportJWK, generateKeyPair, SignJWT } from "npm:jose@6.1.3";
import { verifyServiceAssertion } from "../_shared/auth.ts";
import { serviceHandler } from "../_shared/handler.ts";
import { assertEquals, fakeDatabase, requestBody } from "./test_helpers.ts";

const issuer = "https://mark-lee.test";
const audience = "nail-source-api";
const { privateKey, publicKey } = await generateKeyPair("ES256", { extractable: true });
const publicJwk = await exportJWK(publicKey);
publicJwk.kid = "2026-08";
Deno.env.set("MARK_LEE_ASSERTION_ISSUER", issuer);
Deno.env.set("MARK_LEE_ASSERTION_AUDIENCE", audience);
Deno.env.set("MARK_LEE_ASSERTION_JWKS", JSON.stringify({ keys: [publicJwk] }));

async function token(overrides: Record<string, unknown> = {}, signingKey = privateKey): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({ capabilities: ["availability:read"], business_refs: ["nail-source"], ...overrides })
    .setProtectedHeader({ alg: "ES256", kid: "2026-08" }).setIssuer(String(overrides.iss ?? issuer))
    .setAudience(String(overrides.aud ?? audience)).setSubject("mark-lee").setJti(
      String(overrides.jti ?? crypto.randomUUID()),
    )
    .setIssuedAt(Number(overrides.iat ?? now)).setExpirationTime(Number(overrides.exp ?? now + 120))
    .sign(signingKey);
}

function serviceRequest(jwt: string, body: Record<string, unknown> = requestBody()) {
  return new Request("http://local/mark-lee-booking-api", {
    method: "POST",
    headers: { authorization: `Bearer ${jwt}` },
    body: JSON.stringify(body),
  });
}

Deno.test("valid asymmetric service assertion is accepted", async () => {
  const parsed = await verifyServiceAssertion(serviceRequest(await token()));
  assertEquals(parsed.subject, "mark-lee");
  assertEquals(parsed.capabilities, ["availability:read"]);
});

Deno.test("expired, not-yet-valid, wrong issuer, and wrong audience assertions fail", async () => {
  const now = Math.floor(Date.now() / 1000);
  const tokens = [
    await token({ iat: now - 240, exp: now - 10 }),
    await token({ nbf: now + 60 }),
    await token({ iss: "https://evil.test" }),
    await token({ aud: "other-api" }),
  ];
  for (const jwt of tokens) {
    let failed = false;
    try {
      await verifyServiceAssertion(serviceRequest(jwt));
    } catch {
      failed = true;
    }
    assertEquals(failed, true);
  }
});

Deno.test("invalid signature fails", async () => {
  const other = await generateKeyPair("ES256");
  let failed = false;
  try {
    await verifyServiceAssertion(serviceRequest(await token({}, other.privateKey)));
  } catch {
    failed = true;
  }
  assertEquals(failed, true);
});

Deno.test("missing capability and wrong business scope are forbidden", async () => {
  for (const claims of [{ capabilities: ["bookings:read"] }, { business_refs: ["other-business"] }]) {
    const response = await serviceHandler(fakeDatabase())(serviceRequest(await token(claims)));
    assertEquals(response.status, 403);
  }
});

Deno.test("replayed jti is rejected", async () => {
  let consumed = false;
  const db = fakeDatabase({
    consumeAssertion: () => {
      if (consumed) return Promise.resolve(false);
      consumed = true;
      return Promise.resolve(true);
    },
  });
  const jwt = await token({ jti: "unique-replay-test-jti-1234" });
  assertEquals((await serviceHandler(db)(serviceRequest(jwt))).status, 200);
  assertEquals((await serviceHandler(db)(serviceRequest(jwt))).status, 409);
});

Deno.test("caller-supplied account ID is ignored by the v1 contract", async () => {
  let captured = "";
  const db = fakeDatabase({
    resolveServicePrincipal: (_assertion, _business, _capability) => {
      captured = "derived-account";
      return Promise.resolve({
        accountId: captured,
        businessId: "10000000-0000-4000-8000-000000000001",
        actorId: captured,
        actorType: "SERVICE",
        capabilities: ["availability:read"],
      });
    },
  });
  const response = await serviceHandler(db)(
    serviceRequest(await token(), { ...requestBody(), accountId: "forged-account" }),
  );
  assertEquals(response.status, 200);
  assertEquals(captured, "derived-account");
});
