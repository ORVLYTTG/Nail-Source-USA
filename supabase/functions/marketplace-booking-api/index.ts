import { createUserAuthenticator } from "../_shared/auth.ts";
import { createBookingDatabase } from "../_shared/database.ts";
import { marketplaceHandler } from "../_shared/handler.ts";

Deno.serve(marketplaceHandler(createBookingDatabase(), createUserAuthenticator()));
