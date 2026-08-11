import React, { useState } from 'react';
import type { Booking } from '../db/types';
import { PrimaryButton, SecondaryButton } from './UI';

interface ReviewFlowProps {
  booking: Booking;
  onClose: () => void;
  onSubmit: (experienceRating: number, shopRating: number, comment: string) => Promise<void>;
}

const StarRating: React.FC<{ label: string; value: number; onChange: (value: number) => void }> = ({ label, value, onChange }) => (
  <fieldset>
    <legend className="mb-2 text-sm font-medium text-zinc-200">{label}</legend>
    <div className="flex gap-2" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} out of 5 stars`}
          onClick={() => onChange(star)}
          className={`text-3xl transition ${star <= value ? 'text-amber-400' : 'text-zinc-700 hover:text-zinc-500'}`}
        >
          ★
        </button>
      ))}
    </div>
  </fieldset>
);

export const ReviewFlow: React.FC<ReviewFlowProps> = ({ booking, onClose, onSubmit }) => {
  const [experienceRating, setExperienceRating] = useState(0);
  const [shopRating, setShopRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!experienceRating || !shopRating) {
      setError('Choose both an experience rating and a shop rating.');
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await onSubmit(experienceRating, shopRating, comment.trim());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your review could not be submitted.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="review-title">
      <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
        <div>
          <h2 id="review-title" className="text-lg font-bold text-zinc-100">Rate your visit</h2>
          <p className="mt-1 text-xs text-zinc-400">{booking.serviceName} with {booking.professionalName}</p>
        </div>
        <StarRating label="Overall experience" value={experienceRating} onChange={setExperienceRating} />
        <StarRating label="Shop" value={shopRating} onChange={setShopRating} />
        <label className="block text-sm font-medium text-zinc-200">
          Tell us more <span className="font-normal text-zinc-500">(optional)</span>
          <textarea
            value={comment}
            onChange={event => setComment(event.target.value)}
            maxLength={2000}
            rows={4}
            className="mt-2 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-sm text-zinc-100 outline-none focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30"
            placeholder="What stood out about the shop and your appointment?"
          />
          <span className="mt-1 block text-right text-[10px] text-zinc-500">{comment.length}/2000</span>
        </label>
        {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
        <div className="flex gap-3">
          <SecondaryButton type="button" label="Not now" onClick={onClose} disabled={submitting} />
          <PrimaryButton type="submit" label={submitting ? 'Submitting…' : 'Submit review'} disabled={submitting} />
        </div>
      </form>
    </div>
  );
};
