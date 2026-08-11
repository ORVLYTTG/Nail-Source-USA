import postgres from "npm:postgres@3.4.7";
import { ApiError, correlationId, errorResponse, successResponse } from "../_shared/http.ts";
import { type OutboxEvent, signWebhook, webhookEnvelope } from "../_shared/webhook.ts";

type KeySet = { activeKeyId: string; keys: Record<string, string> };

function secureEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let mismatch = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) mismatch |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return mismatch === 0;
}

async function runWorker(
  fetcher: typeof fetch = fetch,
): Promise<{ processed: number; delivered: number; failed: number }> {
  const url = Deno.env.get("MARK_LEE_WEBHOOK_URL");
  const databaseUrl = Deno.env.get("SUPABASE_DB_URL");
  const rawKeys = Deno.env.get("MARK_LEE_WEBHOOK_KEYS");
  if (!url || !databaseUrl || !rawKeys) {
    throw new ApiError(503, "webhook_not_configured", "Webhook destination is not configured", true);
  }
  const keySet = JSON.parse(rawKeys) as KeySet;
  const secret = keySet.keys[keySet.activeKeyId];
  if (!keySet.activeKeyId || !secret) throw new Error("Active webhook signing key is missing");
  const sql = postgres(databaseUrl, { prepare: false, max: 2, idle_timeout: 20 });
  try {
    const events = await sql.begin(async (tx) =>
      await tx<OutboxEvent[]>`
      with claimed as (
        select event_id from booking_api.integration_outbox
        where delivery_status in ('PENDING','FAILED') and coalesce(next_attempt_at, occurred_at) <= now()
        order by occurred_at for update skip locked limit 20
      )
      update booking_api.integration_outbox o set delivery_status='PROCESSING', last_attempt_at=now(), attempt_count=attempt_count+1
      from claimed where o.event_id=claimed.event_id
      returning o.event_id, o.schema_version, o.event_type,
        coalesce((select m.public_id from booking_api.marketplace_resource_mappings m
          where m.business_id=o.business_id and m.resource_type='business' and m.active limit 1), o.business_id::text) business_ref,
        o.aggregate_id, o.occurred_at, o.correlation_id, o.payload, o.attempt_count`
    );
    let delivered = 0;
    for (const event of events) {
      const envelope = webhookEnvelope(event);
      const body = JSON.stringify(envelope);
      const timestamp = String(Math.floor(Date.now() / 1000));
      let status: number | null = null;
      let errorCode: string | null = null;
      try {
        const response = await fetcher(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-nail-source-event-id": event.event_id,
            "x-nail-source-timestamp": timestamp,
            "x-nail-source-key-id": keySet.activeKeyId,
            "x-nail-source-signature": await signWebhook(body, event.event_id, timestamp, secret),
          },
          body,
        });
        status = response.status;
        if (!response.ok) errorCode = `http_${response.status}`;
      } catch {
        errorCode = "network_error";
      }
      const ok = errorCode === null;
      if (ok) delivered++;
      await sql.begin(async (tx) => {
        await tx`insert into booking_api.outbox_delivery_attempts(event_id, endpoint_key, attempt_number, response_status, error_code)
          select event_id, ${keySet.activeKeyId}, attempt_count, ${status}, ${errorCode}
          from booking_api.integration_outbox where event_id=${event.event_id}::uuid`;
        await tx`update booking_api.integration_outbox set delivery_status=${ok ? "DELIVERED" : "FAILED"},
          delivered_at=${ok ? new Date() : null}, last_error=${errorCode},
          next_attempt_at=${
          ok
            ? null
            : new Date(Date.now() + Math.min(3600, 2 ** Math.min(Number(event.attempt_count ?? 1), 10) * 15) * 1000)
        }
          where event_id=${event.event_id}::uuid`;
      });
    }
    return { processed: events.length, delivered, failed: events.length - delivered };
  } finally {
    await sql.end();
  }
}

Deno.serve(async (request) => {
  let correlation: string = crypto.randomUUID();
  try {
    correlation = correlationId(request.headers);
    if (request.method !== "POST") throw new ApiError(405, "method_not_allowed", "POST required");
    const configured = Deno.env.get("OUTBOX_WORKER_TOKEN");
    const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    if (!configured || !secureEqual(configured, supplied)) {
      throw new ApiError(401, "unauthenticated", "Worker authentication required");
    }
    return successResponse(await runWorker(), 200, correlation);
  } catch (error) {
    return errorResponse(error, correlation);
  }
});

export { runWorker };
