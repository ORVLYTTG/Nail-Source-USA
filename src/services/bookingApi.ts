import { supabase } from '../lib/supabase';

export type BookingApiOperation =
  | 'getAvailability'
  | 'createHold'
  | 'releaseHold'
  | 'createBooking'
  | 'getBooking'
  | 'rescheduleBooking'
  | 'cancelBooking';

type ApiEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string; retryable: boolean };
  correlationId: string;
};

const configuredBusinessRef = import.meta.env.VITE_NAIL_SOURCE_BUSINESS_REF?.trim();
const configuredLocationRef = import.meta.env.VITE_NAIL_SOURCE_LOCATION_REF?.trim();

export function bookingApiContext(locationRef?: string) {
  if (!configuredBusinessRef) throw new Error('Live booking is missing VITE_NAIL_SOURCE_BUSINESS_REF.');
  const resolvedLocation = locationRef || configuredLocationRef;
  if (!resolvedLocation) throw new Error('Live booking is missing a trusted marketplace location reference.');
  return { businessRef: configuredBusinessRef, locationRef: resolvedLocation };
}

export async function invokeBookingApi<T>(
  operation: BookingApiOperation,
  body: Record<string, unknown>,
  mutation = false
): Promise<T> {
  const correlationId = crypto.randomUUID();
  const headers: Record<string, string> = { 'x-correlation-id': correlationId };
  if (mutation) headers['idempotency-key'] = crypto.randomUUID();
  const { data, error } = await supabase.functions.invoke<ApiEnvelope<T>>('marketplace-booking-api', {
    body: { version: 'v1', operation, ...body },
    headers
  });
  if (error) throw new Error(`Booking API request failed (${correlationId}): ${error.message}`);
  if (!data?.ok) {
    const apiError = data?.error;
    throw new Error(`${apiError?.message || 'Booking API request failed'} (${data?.correlationId || correlationId})`);
  }
  return data.data as T;
}
