export type OutboxEvent = {
  event_id: string;
  schema_version: number;
  event_type: string;
  business_ref: string;
  aggregate_id: string;
  occurred_at: string;
  correlation_id: string;
  payload: Record<string, unknown>;
  attempt_count?: number;
};

const SAFE_PAYLOAD_KEYS = new Set(["location_id", "staff_id", "service_id", "starts_at", "ends_at", "status"]);

export function webhookEnvelope(event: OutboxEvent) {
  const payload = Object.fromEntries(Object.entries(event.payload).filter(([key]) => SAFE_PAYLOAD_KEYS.has(key)));
  return {
    event_id: event.event_id,
    schema_version: event.schema_version,
    event_type: event.event_type,
    business_ref: event.business_ref,
    aggregate_ref: event.aggregate_id,
    occurred_at: event.occurred_at,
    correlation_id: event.correlation_id,
    payload,
  };
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function signWebhook(body: string, eventId: string, timestamp: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const digest = base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(body))));
  const canonical = `${timestamp}.${eventId}.${digest}`;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return base64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(canonical))));
}
