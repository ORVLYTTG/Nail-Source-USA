import React, { useContext, useState, useEffect } from 'react';
import db from '../db/mockDb';
import { AuthContext } from '../context/AuthContext';
import { BookingCard } from '../components/Cards';
import { marketplaceService } from '../services/marketplace';
import { Booking } from '../db/types';

export const BookingsTab: React.FC = () => {
  const { user } = useContext(AuthContext);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      const data = await marketplaceService.getBookings(user.id, false);
      setBookings(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, [user.id]);

  const handleCancelBooking = (bookingId: string) => {
    const updated = bookings.map(b =>
      b.id === bookingId ? { ...b, bookingStatus: 'CANCELLED' as const } : b
    );
    db.saveBookings(updated);
    setBookings(updated);
    db.recordEvent('booking_cancelled', { bookingId });
  };

  const handleGetDirections = (address: string) => {
    alert(`Directions requested for:\n${address}`);
    db.recordEvent('directions_requested', { address });
  };

  const customerBookings = bookings.filter(b => b.customerId === user.id);

  return (
    <div className="flex flex-col h-full bg-zinc-950 px-4 pt-4">
      <h1 className="text-xl font-bold tracking-tight text-zinc-100 mb-4">Your Bookings</h1>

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
            />
          ))}
        </div>
      )}
    </div>
  );
};
