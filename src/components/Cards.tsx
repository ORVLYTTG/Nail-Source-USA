import React from 'react';
import { Rating, StatusBadge } from './UI';
import { ProfessionalProfile, Salon, Supplier, PortfolioItem, Booking, AttentionItem } from '../db/types';

// Card for listing professionals
export const ProfessionalCard: React.FC<{ profile: ProfessionalProfile; onClick: () => void }> = ({ profile, onClick }) => (
  <div onClick={onClick} className="bg-zinc-900/40 hover:bg-zinc-900 border border-zinc-800/80 rounded-xl p-4 flex gap-4 cursor-pointer transition duration-200">
    <img src={profile.avatar} alt={profile.name} className="w-16 h-16 rounded-xl object-cover border border-zinc-800" />
    <div className="flex-1 min-w-0">
      <div className="flex justify-between items-start">
        <h4 className="font-semibold text-zinc-100 truncate text-sm">{profile.name}</h4>
        <Rating value={profile.rating} />
      </div>
      <p className="text-xs text-zinc-400 mt-0.5">@{profile.username}</p>
      <p className="text-xs text-zinc-500 mt-1 line-clamp-2">{profile.bio}</p>
      <div className="flex gap-2 mt-2">
        <span className="text-[10px] bg-zinc-800 px-2 py-0.5 rounded text-zinc-400 font-medium">
          {profile.workplaceType.replace('_', ' ')}
        </span>
        <span className="text-[10px] bg-zinc-800 px-2 py-0.5 rounded text-zinc-400 font-medium">
          {profile.experienceYears}y exp
        </span>
      </div>
    </div>
  </div>
);

// Card for listing salons
export const SalonCard: React.FC<{ salon: Salon; onClick: () => void }> = ({ salon, onClick }) => (
  <div onClick={onClick} className="bg-zinc-900/40 hover:bg-zinc-900 border border-zinc-800/80 rounded-xl overflow-hidden cursor-pointer transition duration-200">
    <div className="h-28 w-full relative">
      <img src={salon.coverPhoto} alt={salon.name} className="w-full h-full object-cover" />
      <div className="absolute top-2 right-2">
        <Rating value={salon.rating} />
      </div>
    </div>
    <div className="p-3">
      <div className="flex justify-between items-start">
        <h4 className="font-semibold text-zinc-150 text-sm">{salon.name}</h4>
        <span className="text-[10px] text-rose-400 font-medium">Walk-ins Ok</span>
      </div>
      <p className="text-xs text-zinc-500 mt-1 truncate">{salon.address}</p>
    </div>
  </div>
);

// Card for listing nail suppliers
export const SupplierCard: React.FC<{ supplier: Supplier; onClick: () => void }> = ({ supplier, onClick }) => (
  <div onClick={onClick} className="bg-zinc-900/40 hover:bg-zinc-900 border border-zinc-800/80 rounded-xl p-4 flex gap-4 cursor-pointer transition duration-200">
    <div className="w-16 h-16 rounded-xl bg-zinc-800 flex items-center justify-center text-rose-500">
      <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    </div>
    <div className="flex-1 min-w-0">
      <div className="flex justify-between items-start">
        <h4 className="font-semibold text-zinc-100 truncate text-sm">{supplier.name}</h4>
        <span className="text-[9px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded font-medium">
          {supplier.isProfessionalOnly ? 'PRO ONLY' : 'PUBLIC'}
        </span>
      </div>
      <p className="text-xs text-zinc-500 mt-1 truncate">{supplier.address}</p>
      <p className="text-[10px] text-zinc-400 mt-1.5 font-medium truncate">
        Brands: {supplier.brands.slice(0, 3).join(', ')}
      </p>
    </div>
  </div>
);

// Visual Discovery card (nail looks)
export const PortfolioCard: React.FC<{ item: PortfolioItem; onClick: () => void }> = ({ item, onClick }) => (
  <div onClick={onClick} className="relative aspect-[3/4] rounded-xl overflow-hidden cursor-pointer group border border-zinc-900">
    <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-3 flex flex-col justify-end">
      <h5 className="text-xs font-semibold text-white truncate">{item.title}</h5>
      <div className="flex justify-between items-center mt-1">
        <span className="text-[9px] text-zinc-300">Likes: {item.likes}</span>
        <span className="text-[9px] bg-rose-500/80 px-1.5 py-0.5 rounded text-white font-bold">Book Look</span>
      </div>
    </div>
  </div>
);

// Simple alert/attention cards
export const AttentionCard: React.FC<{ item: AttentionItem; onAction: () => void }> = ({ item, onAction }) => (
  <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 flex flex-col gap-2.5">
    <div className="flex justify-between items-start">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
        <h5 className="text-sm font-semibold text-zinc-150">{item.title}</h5>
      </div>
      <StatusBadge status={item.priority} />
    </div>
    <p className="text-xs text-zinc-400 leading-relaxed">{item.description}</p>
    <button
      onClick={onAction}
      className="self-end text-xs font-bold text-rose-400 hover:text-rose-300 flex items-center gap-1 transition"
    >
      {item.recommendedAction} &rarr;
    </button>
  </div>
);

// Customer booking receipt card
export const BookingCard: React.FC<{ booking: Booking; onCancel?: () => void; onDirections?: () => void; onReview?: () => void; reviewed?: boolean }> = ({ booking, onCancel, onDirections, onReview, reviewed }) => (
  <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 flex flex-col gap-3">
    <div className="flex justify-between items-start">
      <div>
        <h5 className="font-semibold text-zinc-200 text-sm">{booking.serviceName}</h5>
        <p className="text-xs text-zinc-400 mt-0.5">with {booking.professionalName}</p>
      </div>
      <StatusBadge status={booking.bookingStatus} />
    </div>
    <div className="grid grid-cols-2 gap-2 py-2 border-y border-zinc-800/60 text-xs">
      <div>
        <p className="text-zinc-500">Date & Time</p>
        <p className="text-zinc-300 font-medium">{booking.date} @ {booking.startTime}</p>
      </div>
      <div>
        <p className="text-zinc-500">Amount Paid</p>
        <p className="text-zinc-300 font-medium">${booking.total.toFixed(2)}</p>
      </div>
    </div>
    <div className="flex justify-end gap-2 text-xs">
      {onDirections && (
        <button onClick={onDirections} className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold transition">
          Get Directions
        </button>
      )}
      {booking.bookingStatus === 'PENDING' && onCancel && (
        <button onClick={onCancel} className="px-3 py-1.5 rounded-lg border border-rose-500/20 text-rose-400 hover:bg-rose-500/5 font-semibold transition">
          Cancel Request
        </button>
      )}
      {booking.bookingStatus === 'COMPLETED' && reviewed && (
        <span className="px-3 py-1.5 text-zinc-500">Review submitted</span>
      )}
      {booking.bookingStatus === 'COMPLETED' && !reviewed && onReview && (
        <button onClick={onReview} className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition">
          Rate your visit
        </button>
      )}
    </div>
  </div>
);
