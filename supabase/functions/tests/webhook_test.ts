import { signWebhook, webhookEnvelope } from "../_shared/webhook.ts";
import { assertEquals } from "./test_helpers.ts";

const event = {
  event_id: "10000000-0000-4000-8000-000000000001",
  schema_version: 1,
  event_type: "booking.created",
  business_ref: "nail-source",
  aggregate_id: "20000000-0000-4000-8000-000000000001",
  occurred_at: "2030-01-01T00:00:00Z",
  correlation_id: "corr-12345678",
  payload: {
    service_id: "srv1",
    starts_at: "2030-01-02T10:00:00Z",
    customer_name: "Private",
    email: "private@example.com",
  },
};

Deno.test("webhook event ID and signature are deterministic", async () => {
  const body = JSON.stringify(webhookEnvelope(event));
  const first = await signWebhook(body, event.event_id, "1700000000", "secret");
  const second = await signWebhook(body, event.event_id, "1700000000", "secret");
  assertEquals(first, second);
  assertEquals(webhookEnvelope(event).event_id, event.event_id);
});

Deno.test("webhook payload removes customer PII and supports receiver dedupe", () => {
  const envelope = webhookEnvelope(event);
  assertEquals("customer_name" in envelope.payload, false);
  assertEquals("email" in envelope.payload, false);
  assertEquals(envelope.event_id, event.event_id);
});
