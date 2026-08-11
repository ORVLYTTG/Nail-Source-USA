import { isLocalDemoMode, supabase } from '../lib/supabase';
import db from '../db/mockDb';
import type { Review } from '../db/types';

type ReviewEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
  correlationId: string;
};

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const correlationId = crypto.randomUUID();
  const { data, error } = await supabase.functions.invoke<ReviewEnvelope<T>>('customer-reviews-api', {
    body: { version: 'v1', ...body },
    headers: { 'x-correlation-id': correlationId }
  });
  if (error) throw new Error(`Review request failed (${correlationId}): ${error.message}`);
  if (!data?.ok) throw new Error(`${data?.error?.message || 'Review request failed'} (${data?.correlationId || correlationId})`);
  return data.data as T;
}

export const reviewService = {
  async reviewedBookingRefs(userId: string): Promise<string[]> {
    if (isLocalDemoMode) return db.getReviews().filter(review => review.customerId === userId).map(review => review.bookingId);
    return (await invoke<{ bookingRefs: string[] }>({ operation: 'listMine' })).bookingRefs;
  },

  async submit(input: {
    bookingId: string;
    customerId: string;
    customerName: string;
    experienceRating: number;
    shopRating: number;
    comment: string;
  }): Promise<Review | null> {
    if (isLocalDemoMode) return db.createReview({
      bookingId: input.bookingId,
      customerId: input.customerId,
      customerName: input.customerName,
      rating: input.experienceRating,
      shopRating: input.shopRating,
      text: input.comment
    });
    await invoke({
      operation: 'submit',
      bookingRef: input.bookingId,
      experienceRating: input.experienceRating,
      shopRating: input.shopRating,
      comment: input.comment
    });
    return null;
  }
};
