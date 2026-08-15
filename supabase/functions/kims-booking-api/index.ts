import { verifyServiceAssertion } from "../_shared/auth.ts";
import { createBookingDatabase } from "../_shared/database.ts";
import { serviceHandler } from "../_shared/handler.ts";

const authenticateKim = (request: Request) => verifyServiceAssertion(request, new Date(), {
  issuer: "KIMS_ASSERTION_ISSUER",
  audience: "KIMS_ASSERTION_AUDIENCE",
  jwks: "KIMS_ASSERTION_JWKS",
  label: "Kim's Nails",
});

Deno.serve(serviceHandler(createBookingDatabase(), authenticateKim));
