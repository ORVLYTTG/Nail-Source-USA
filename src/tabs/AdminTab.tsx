import React, { useState } from 'react';
import db from '../db/mockDb';
import { Rating, StatusBadge } from '../components/UI';

export const AdminControlCenter: React.FC = () => {
  const [bookings, setBookings] = useState(db.getBookings());
  const [salons, setSalons] = useState(db.getSalons());
  const [reviews, setReviews] = useState(db.getReviews());

  const handleModerateReview = (reviewId: string) => {
    const updated = reviews.map(r =>
      r.id === reviewId ? { ...r, verified: !r.verified } : r
    );
    db.saveReviews(updated);
    setReviews(updated);
    db.recordEvent('review_moderated', { reviewId });
  };

  const users = db.getUsers();

  return (
    <div className="flex flex-col h-full bg-zinc-950 px-4 pt-6 overflow-y-auto pb-10">
      <div className="border-b border-zinc-900 pb-3 mb-5">
        <h1 className="text-xl font-bold text-zinc-100">Admin Control Center</h1>
        <p className="text-xs text-zinc-500 mt-0.5">Marketplace monitoring dashboard & oversight console.</p>
      </div>

      {/* Network Overview Stats */}
      <div className="grid grid-cols-4 gap-2 mb-6 text-center text-xs">
        <div className="bg-zinc-900 border border-zinc-800 p-2.5 rounded-xl">
          <p className="text-zinc-500 font-medium">Users</p>
          <p className="text-sm font-bold text-zinc-200 mt-1">{users.length}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 p-2.5 rounded-xl">
          <p className="text-zinc-500 font-medium">Salons</p>
          <p className="text-sm font-bold text-zinc-200 mt-1">{salons.length}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 p-2.5 rounded-xl">
          <p className="text-zinc-500 font-medium">Bookings</p>
          <p className="text-sm font-bold text-zinc-200 mt-1">{bookings.length}</p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 p-2.5 rounded-xl">
          <p className="text-zinc-500 font-medium">Reviews</p>
          <p className="text-sm font-bold text-rose-400 mt-1">{reviews.length}</p>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        {/* Claims Directory */}
        <div className="bg-zinc-900/60 border border-zinc-850 p-4 rounded-xl">
          <h3 className="text-xs font-bold text-zinc-300 uppercase mb-3">Claim Operations</h3>
          <div className="flex flex-col gap-2.5">
            {salons.map(s => (
              <div key={s.id} className="flex justify-between items-center text-xs">
                <div>
                  <p className="font-semibold text-zinc-200">{s.name}</p>
                  <p className="text-[10px] text-zinc-500">Owner ID: {s.ownerId}</p>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  s.isClaimed
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    : 'bg-zinc-800 text-zinc-500'
                }`}>
                  {s.isClaimed ? 'CLAIMED' : 'UNCLAIMED'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Audit Reviews */}
        <div className="bg-zinc-900/60 border border-zinc-850 p-4 rounded-xl">
          <h3 className="text-xs font-bold text-zinc-300 uppercase mb-3">Moderation Queue</h3>
          <div className="flex flex-col gap-3.5">
            {reviews.map(r => (
              <div key={r.id} className="flex flex-col gap-2 text-xs border-b border-zinc-850 pb-3 last:border-0 last:pb-0">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-semibold text-zinc-200">{r.customerName}</p>
                    <Rating value={r.rating} />
                  </div>
                  <button
                    onClick={() => handleModerateReview(r.id)}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition ${
                      r.verified
                        ? 'bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
                        : 'bg-zinc-850 text-zinc-400 hover:bg-zinc-800'
                    }`}
                  >
                    {r.verified ? 'Revoke Verified' : 'Verify Review'}
                  </button>
                </div>
                <p className="text-zinc-400 italic">"{r.text}"</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
