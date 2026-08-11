import React, { useCallback, useContext, useState, useEffect } from 'react';
import { AuthContext } from '../context/auth-context';
import { BookingCard } from '../components/Cards';
import { marketplaceService } from '../services/marketplace';
import { Booking } from '../db/types';
import { ReviewFlow } from '../components/ReviewFlow';
import { reviewService } from '../services/reviews';

export const BookingsTab: React.FC = () => {
  const { user } = useContext(AuthContext);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reviewedBookingIds, setReviewedBookingIds] = useState<Set<string>>(new Set());
  const [reviewing, setReviewing] = useState<Booking | null>(null);

  const fetchBookings = useCallback(async () => {
    try {
      setLoading(true);
      const data = await marketplaceService.getBookings(user.id, false);
      setBookings(data);
      setReviewedBookingIds(new Set(await reviewService.reviewedBookingRefs(user.id)));
    } catch (err) {
      console.error(err);
      setErrorMessage(err instanceof Error ? err.message : 'Bookings could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const handleCancelBooking = async (bookingId: string) => {
    try {
      setErrorMessage(null);
      await marketplaceService.cancelBooking(bookingId);
      setBookings(current => current.map(booking =>
        booking.id === bookingId ? { ...booking, bookingStatus: 'CANCELLED' as const } : booking
      ));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Booking could not be cancelled.');
    }
  };

  const handleGetDirections = (address: string) => {
    alert(`Directions requested for:\n${address}`);
  };

  const handleSubmitReview = async (experienceRating: number, shopRating: number, comment: string) => {
    if (!reviewing) return;
    await reviewService.submit({
      bookingId: reviewing.id,
      customerId: user.id,
      customerName: user.name,
      experienceRating,
      shopRating,
      comment
    });
    setReviewedBookingIds(current => new Set(current).add(reviewing.id));
    setReviewing(null);
  };

  const customerBookings = bookings.filter(b => b.customerId === user.id);

  return (
    <div className="flex flex-col h-full bg-zinc-950 px-4 pt-4">
      <h1 className="text-xl font-bold tracking-tight text-zinc-100 mb-4">Your Bookings</h1>
      {errorMessage && <p role="alert" className="mb-3 text-xs text-red-400">{errorMessage}</p>}

      {loading ? (
        <div className="flex flex-col gap-4 animate-pulse">
          <div className="h-24 bg-zinc-900 rounded-xl" />
          <div className="h-24 bg-zinc-900 rounded-xl" />
        </div>
      ) : customerBookings.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-2">
          <span className="text-3xl">🗓️</span>
          <p className="font-semibold text-zinc-300 text-sm">No appointments scheduled</p>
          <p className="text-xs text-zinc-500 max-w-xs">Discover nail techs and salons in explore view to schedule your next manicure.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto flex flex-col gap-3 pb-6">
          {customerBookings.map(booking => (
            <BookingCard
              key={booking.id}
              booking={booking}
              onCancel={() => handleCancelBooking(booking.id)}
              onDirections={() => handleGetDirections('Downtown Boston, MA')}
              onReview={() => setReviewing(booking)}
              reviewed={reviewedBookingIds.has(booking.id)}
            />
          ))}
        </div>
      )}
      {reviewing && (
        <ReviewFlow booking={reviewing} onClose={() => setReviewing(null)} onSubmit={handleSubmitReview} />
      )}
    </div>
  );
};
