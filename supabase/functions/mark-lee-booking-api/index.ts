import { createBookingDatabase } from "../_shared/database.ts";
import { serviceHandler } from "../_shared/handler.ts";

Deno.serve(serviceHandler(createBookingDatabase()));
