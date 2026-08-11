import React, { useContext, useState, useEffect } from 'react';
import db from '../db/mockDb';
import { AuthContext } from '../context/AuthContext';
import { AttentionCard } from '../components/Cards';
import { AttentionItem, Booking } from '../db/types';
import { StatusBadge } from '../components/UI';
import { marketplaceService } from '../services/marketplace';

export const HomeTab: React.FC<{
  onSelectAction: (action: 'BOOK' | 'NEAR_ME' | 'AVAILABLE_TODAY') => void;
}> = ({ onSelectAction }) => {
  const { user } = useContext(AuthContext);

  // Load context specific dashboards: CUSTOMER, INDEPENDENT_NAIL_TECH, SALON_OWNER
  const isCustomer = user.roles.includes('CUSTOMER') && !user.roles.includes('INDEPENDENT_NAIL_TECH') && !user.roles.includes('SALON_OWNER');
  const isTech = user.roles.includes('INDEPENDENT_NAIL_TECH');
  const isOwner = user.roles.includes('SALON_OWNER');

  // Load and manage dynamic states for tech/owner dashboards
  const [attentionItems, setAttentionItems] = useState<AttentionItem[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHomeDetails = async () => {
      try {
        setLoading(true);
        const [att, bks] = await Promise.all([
          marketplaceService.getAttentionItems(user.id),
          marketplaceService.getBookings(user.id, isTech)
        ]);
        setAttentionItems(att);
        setBookings(bks);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchHomeDetails();
  }, [user.id, isTech]);

  const handleResolveAttention = (item: AttentionItem) => {
    // Simulate resolution
    const items = db.getAttention();
    const updated = items.map(i => i.id === item.id ? { ...i, status: 'RESOLVED' as const } : i);
    db.saveAttention(updated);
    setAttentionItems(updated.filter(i => i.status === 'OPEN'));

    // Handle specific entities
    if (item.type === 'CONFIRMATION_REQUIRED' && item.entityId) {
      const allBookings = db.getBookings();
      const updatedBookings = allBookings.map(b =>
        b.id === item.entityId ? { ...b, bookingStatus: 'CONFIRMED' as const } : b
      );
      db.saveBookings(updatedBookings);
      setBookings(updatedBookings);
    }
  };

  const handleCheckIn = (bookingId: string) => {
    const allBookings = db.getBookings();
    const updatedBookings = allBookings.map(b =>
      b.id === bookingId ? { ...b, checkedInTimestamp: new Date().toISOString(), bookingStatus: 'IN_PROGRESS' as const } : b
    );
    db.saveBookings(updatedBookings);
    setBookings(updatedBookings);
    db.recordEvent('professional_checked_in_client', { bookingId });
  };

  const handleOfferSlot = () => {
    alert("Slot offered successfully! Your notification is pushed to nearby customers searching 'AVAILABLE TODAY'.");
    db.recordEvent('open_slot_viewed');
  };

  // --- CUSTOMER HOME PANEL ---
  if (isCustomer) {
    return (
      <div className="flex flex-col h-full bg-zinc-950 px-4 pt-6 overflow-y-auto pb-10">
        {/* Header */}
        <div className="flex flex-col mb-6">
          <p className="text-zinc-500 text-xs font-semibold uppercase tracking-wider">Hello, {user.name} 👋</p>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-150 mt-1">What do you need today?</h1>
        </div>

        {/* Discovery Action Options Grid */}
        <div className="grid grid-cols-1 gap-3.5 mb-8">
          <div
            onClick={() => onSelectAction('BOOK')}
            className="group relative h-28 rounded-2xl overflow-hidden cursor-pointer border border-zinc-800 hover:border-rose-500/30 transition-all p-5 flex flex-col justify-between"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-rose-600/20 to-transparent z-0" />
            <div className="relative z-10">
              <span className="text-2xl">💅</span>
              <h3 className="font-bold text-zinc-200 text-base mt-2">Book Nails</h3>
            </div>
            <p className="relative z-10 text-[11px] text-zinc-400">Discover hand-painted artists and premium salons</p>
          </div>

          <div
            onClick={() => onSelectAction('AVAILABLE_TODAY')}
            className="group relative h-28 rounded-2xl overflow-hidden cursor-pointer border border-zinc-800 hover:border-amber-500/30 transition-all p-5 flex flex-col justify-between"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-amber-600/20 to-transparent z-0" />
            <div className="relative z-10">
              <span className="text-2xl">⚡</span>
              <h3 className="font-bold text-zinc-200 text-base mt-2">Available Today</h3>
            </div>
            <p className="relative z-10 text-[11px] text-zinc-400">Book instant same-day openings & nail cancellations</p>
          </div>

          <div
            onClick={() => onSelectAction('NEAR_ME')}
            className="group relative h-28 rounded-2xl overflow-hidden cursor-pointer border border-zinc-800 hover:border-blue-500/30 transition-all p-5 flex flex-col justify-between"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 to-transparent z-0" />
            <div className="relative z-10">
              <span className="text-2xl">📍</span>
              <h3 className="font-bold text-zinc-200 text-base mt-2">Nails & Supplies Near Me</h3>
            </div>
            <p className="relative z-10 text-[11px] text-zinc-400">Explore map directory of local stores & services</p>
          </div>
        </div>

        {/* Dynamic Passport Card preview */}
        {user.nailPassport && (
          <div className="bg-zinc-900/50 border border-zinc-850 p-4 rounded-xl">
            <h4 className="font-bold text-zinc-300 text-xs flex items-center gap-1.5 mb-2">
              <span>📇</span> Nail Passport Preferences
            </h4>
            <div className="flex gap-2">
              <span className="text-[10px] bg-zinc-800 px-2.5 py-1 rounded text-zinc-300 font-medium">
                Shape: {user.nailPassport.preferredShape}
              </span>
              <span className="text-[10px] bg-zinc-800 px-2.5 py-1 rounded text-zinc-300 font-medium">
                Length: {user.nailPassport.preferredLength}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- INDEPENDENT TECH DASHBOARD ---
  if (isTech) {
    const todayRevenue = bookings
      .filter(b => b.bookingStatus === 'CONFIRMED' || b.bookingStatus === 'COMPLETED' || b.bookingStatus === 'IN_PROGRESS')
      .reduce((sum, b) => sum + b.price, 0);

    const upcomingAppointments = bookings.filter(b => b.bookingStatus === 'CONFIRMED' || b.bookingStatus === 'PENDING');
    const nextClient = upcomingAppointments[0];

    return (
      <div className="flex flex-col h-full bg-zinc-950 px-4 pt-6 overflow-y-auto pb-10">
        <h1 className="text-lg font-bold text-zinc-250 mb-4">Command Center</h1>

        {/* Revenue Summary Stats */}
        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
            <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Today's Revenue</p>
            <p className="text-2xl font-black text-rose-400 mt-1">${todayRevenue}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
            <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Available Balance</p>
            <p className="text-xl font-bold text-zinc-200 mt-1.5">$542.80</p>
          </div>
        </div>

        {/* Next Client / Check-in control */}
        {nextClient ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 mb-5 flex flex-col gap-3">
            <div>
              <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider">Next Client</p>
              <h3 className="font-bold text-zinc-200 text-sm mt-1">{nextClient.customerName}</h3>
              <p className="text-xs text-rose-400 font-medium mt-0.5">{nextClient.startTime} — {nextClient.serviceName}</p>
            </div>
            {nextClient.checkedInTimestamp ? (
              <span className="text-xs text-emerald-400 font-bold flex items-center gap-1">
                ✓ Client Checked In
              </span>
            ) : (
              <button
                onClick={() => handleCheckIn(nextClient.id)}
                className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 font-semibold text-xs text-white transition"
              >
                [ CHECK IN ]
              </button>
            )}
          </div>
        ) : (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 mb-5 text-center text-xs text-zinc-500">
            No further appointments booked today.
          </div>
        )}

        {/* Open slot match maker action */}
        <div className="bg-zinc-900/60 border border-zinc-850 p-4 rounded-xl mb-5 flex justify-between items-center">
          <div>
            <h4 className="text-xs font-bold text-zinc-300">5:00 PM is currently Open</h4>
            <p className="text-[10px] text-zinc-500 mt-0.5">Push same-day slot to marketplace.</p>
          </div>
          <button
            onClick={handleOfferSlot}
            className="py-1.5 px-3 rounded-lg border border-rose-500/30 text-rose-400 font-bold text-[10px] hover:bg-rose-500/5 transition"
          >
            [ OFFER SLOT ]
          </button>
        </div>

        {/* Attention engine card notifications */}
        {attentionItems.length > 0 && (
          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Attention Required</h4>
            {attentionItems.map(item => (
              <AttentionCard key={item.id} item={item} onAction={() => handleResolveAttention(item)} />
            ))}
          </div>
        )}
      </div>
    );
  }

  // --- SALON OWNER PORTAL ---
  if (isOwner) {
    const totalRevenue = bookings.reduce((sum, b) => sum + b.price, 0);

    return (
      <div className="flex flex-col h-full bg-zinc-950 px-4 pt-6 overflow-y-auto pb-10">
        <div className="flex justify-between items-center mb-5">
          <div>
            <p className="text-zinc-500 text-xs font-semibold">GOOD MORNING</p>
            <h1 className="text-xl font-bold text-zinc-150">Shop Operator</h1>
          </div>
          <StatusBadge status="CONFIRMED" />
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2.5 mb-5 text-center">
          <div className="bg-zinc-900 border border-zinc-800 py-3 rounded-xl">
            <p className="text-[9px] text-zinc-500 font-bold">TODAY</p>
            <p className="text-base font-extrabold text-zinc-200 mt-1">${totalRevenue}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 py-3 rounded-xl">
            <p className="text-[9px] text-zinc-500 font-bold">CLIENTS</p>
            <p className="text-base font-extrabold text-zinc-200 mt-1">{bookings.length}</p>
          </div>
          <div className="bg-zinc-900 border border-zinc-800 py-3 rounded-xl">
            <p className="text-[9px] text-zinc-500 font-bold">TECHS ON DUTY</p>
            <p className="text-base font-extrabold text-rose-400 mt-1">2</p>
          </div>
        </div>

        {/* Schedule list */}
        <div className="bg-zinc-900/60 border border-zinc-850 rounded-xl p-4 mb-5">
          <h3 className="text-xs font-bold text-zinc-400 uppercase mb-3">Today's Schedule</h3>
          <div className="flex flex-col gap-3">
            {bookings.map(b => (
              <div key={b.id} className="flex justify-between items-center text-xs border-b border-zinc-850 pb-2 last:border-0 last:pb-0">
                <div>
                  <p className="font-semibold text-zinc-250">{b.customerName}</p>
                  <p className="text-[10px] text-zinc-500">{b.startTime} - {b.serviceName}</p>
                </div>
                <StatusBadge status={b.bookingStatus} />
              </div>
            ))}
          </div>
        </div>

        {/* Action attention cards */}
        {attentionItems.length > 0 && (
          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-zinc-400 uppercase mb-2">Needs You</h4>
            {attentionItems.map(item => (
              <AttentionCard key={item.id} item={item} onAction={() => handleResolveAttention(item)} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return null;
};
