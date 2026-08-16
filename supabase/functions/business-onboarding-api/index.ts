import { createUserAuthenticator } from "../_shared/auth.ts";
import { createOnboardingDatabase, createOnboardingHandler } from "../_shared/onboarding.ts";

Deno.serve(createOnboardingHandler(createOnboardingDatabase(), createUserAuthenticator()));
