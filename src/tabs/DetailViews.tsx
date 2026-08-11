import React, { useState, useEffect } from 'react';
import db from '../db/mockDb';
import { Rating } from '../components/UI';
import { PortfolioItem, ProfessionalProfile, Salon, Supplier } from '../db/types';
import { marketplaceService } from '../services/marketplace';

export const DetailViews: React.FC<{
  selectedProfileId: string | null;
  selectedSalonId: string | null;
  selectedSupplierId: string | null;
  onBack: () => void;
  onBookService: (techId: string, salonId?: string) => void;
  onBookLook: (look: PortfolioItem) => void;
}> = ({
  selectedProfileId,
  selectedSalonId,
  selectedSupplierId,
  onBack,
  onBookService,
  onBookLook
}) => {
  const [reviews] = useState(db.getReviews());
  const [salons, setSalons] = useState<Salon[]>([]);
  const [profiles, setProfiles] = useState<ProfessionalProfile[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [claimStatus, setClaimStatus] = useState<string | null>(null);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const [p, s, sup] = await Promise.all([
          marketplaceService.getProfessionals(),
          marketplaceService.getSalons(),
          marketplaceService.getSuppliers()
        ]);
        setProfiles(p);
        setSalons(s);
        setSuppliers(sup);
      } catch (err) {
        console.error(err);
      }
    };
    fetchDetails();
  }, [selectedProfileId, selectedSalonId, selectedSupplierId]);

  const portfolio = db.getPortfolio();

  const handleClaim = (salonId: string) => {
    const user = db.getCurrentUser();
    const success = db.claimBusiness(salonId, user.id);
    if (success) {
      db.recordEvent('profile_claim_completed', { salonId });
      setClaimStatus('Business claimed successfully! You are now the owner.');
    } else {
      setClaimStatus('Claim failed. This business is already claimed.');
    }
  };

  const activeProfile = profiles.find(p => p.id === selectedProfileId);
  const activeSalon = salons.find(s => s.id === selectedSalonId);
  const activeSupplier = suppliers.find(s => s.id === selectedSupplierId);

  // Dynamic profile view
  if (activeProfile) {
    const techPortfolio = portfolio.filter(item => item.professionalId === activeProfile.id);
    const techReviews = reviews.filter(rev => rev.verified && rev.customerId !== ''); // Filter mocks

    return (
      <div className="flex flex-col h-full bg-zinc-950 px-4 pt-4 overflow-y-auto pb-10">
        <button onClick={onBack} className="self-start text-xs font-semibold text-zinc-400 border border-zinc-800 px-3 py-1.5 rounded-full mb-4">
          &larr; Back to Discovery
        </button>

        {/* Profile Card Info */}
        <div className="flex items-center gap-4 border-b border-zinc-900 pb-4 mb-4">
          <img src={activeProfile.avatar} alt={activeProfile.name} className="w-16 h-16 rounded-2xl object-cover border border-zinc-800" />
          <div>
            <h2 className="text-lg font-bold text-zinc-150">{activeProfile.name}</h2>
            <p className="text-xs text-zinc-400">@{activeProfile.username}</p>
            <div className="flex items-center gap-2 mt-1.5">
              <Rating value={activeProfile.rating} count={activeProfile.reviewCount} />
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex gap-2.5 mb-5">
          <button
            onClick={() => onBookService(activeProfile.id)}
            className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 font-semibold text-xs text-white transition active:scale-[0.98]"
          >
            Book Nail Appointment
          </button>
          <a
            href={`tel:${activeSalon?.phone || '555-0192'}`}
            className="px-4 py-3 rounded-xl border border-zinc-800 text-zinc-300 font-semibold text-xs flex items-center justify-center transition hover:bg-zinc-900"
          >
            📞 Call Tech
          </a>
        </div>

        {/* Professional details */}
        <div className="flex flex-col gap-4 text-xs">
          <div>
            <h4 className="font-bold text-zinc-300 mb-1">About Me</h4>
            <p className="text-zinc-400 leading-relaxed">{activeProfile.bio}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 bg-zinc-900/40 border border-zinc-850 p-3 rounded-xl">
            <div>
              <p className="text-zinc-500">Workplace</p>
              <p className="text-zinc-300 font-semibold">{activeProfile.workplaceType.replace('_', ' ')}</p>
            </div>
            <div>
              <p className="text-zinc-500">Experience</p>
              <p className="text-zinc-300 font-semibold">{activeProfile.experienceYears} Years</p>
            </div>
            <div>
              <p className="text-zinc-500">Service Area</p>
              <p className="text-zinc-300 font-semibold">{activeProfile.location.address}</p>
            </div>
            <div>
              <p className="text-zinc-500">Languages</p>
              <p className="text-zinc-300 font-semibold">{activeProfile.languages.join(', ')}</p>
            </div>
          </div>

          {/* Portfolio grid */}
          <div>
            <h4 className="font-bold text-zinc-300 mb-2">My Work ({techPortfolio.length})</h4>
            <div className="grid grid-cols-3 gap-2">
              {techPortfolio.map(item => (
                <div key={item.id} className="relative aspect-square rounded-lg overflow-hidden group cursor-pointer" onClick={() => onBookLook(item)}>
                  <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                    <span className="text-[9px] bg-rose-500 px-1.5 py-0.5 rounded text-white font-bold">Book Look</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Policy */}
          <div>
            <h4 className="font-bold text-zinc-300 mb-1">Booking Policies</h4>
            <p className="text-zinc-400 leading-relaxed bg-zinc-900/20 p-2.5 rounded border border-zinc-850">{activeProfile.policies}</p>
          </div>

          {/* Reviews */}
          <div>
            <h4 className="font-bold text-zinc-300 mb-2">Verified Reviews ({techReviews.length})</h4>
            <div className="flex flex-col gap-2.5">
              {techReviews.map(rev => (
                <div key={rev.id} className="bg-zinc-900/30 border border-zinc-850 p-3 rounded-xl flex flex-col gap-1.5">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-zinc-300">{rev.customerName}</span>
                    <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded">Verified</span>
                  </div>
                  <Rating value={rev.rating} />
                  <p className="text-zinc-400 text-xs leading-relaxed">{rev.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Dynamic salon detail view
  if (activeSalon) {
    const salonStaff = profiles.filter(p => p.salonId === activeSalon.id);

    return (
      <div className="flex flex-col h-full bg-zinc-950 px-4 pt-4 overflow-y-auto pb-10">
        <button onClick={onBack} className="self-start text-xs font-semibold text-zinc-400 border border-zinc-800 px-3 py-1.5 rounded-full mb-4">
          &larr; Back to Discovery
        </button>

        <div className="relative h-32 rounded-2xl overflow-hidden mb-4 border border-zinc-900">
          <img src={activeSalon.coverPhoto} alt={activeSalon.name} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent p-4 flex flex-col justify-end">
            <h2 className="text-lg font-bold text-white">{activeSalon.name}</h2>
            <p className="text-xs text-zinc-300 truncate">{activeSalon.address}</p>
          </div>
        </div>

        {/* Claim business portal logic */}
        <div className="bg-rose-500/5 border border-rose-500/15 rounded-xl p-3.5 mb-5 flex flex-col gap-2">
          <p className="text-xs text-zinc-300 font-semibold flex items-center justify-between">
            <span>Is this your salon?</span>
            <span className="text-[10px] text-zinc-500">Unclaimed Portals</span>
          </p>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Verify credentials to edit hours, post availability, configure custom fees, and manage team members.
          </p>
          <button
            onClick={() => handleClaim(activeSalon.id)}
            className="w-full py-2.5 rounded-lg border border-rose-500/35 hover:bg-rose-500/5 font-semibold text-xs text-rose-400 transition"
          >
            Claim Salon Business &rarr;
          </button>
          {claimStatus && <p className="text-[10px] text-emerald-400 font-medium text-center mt-1">{claimStatus}</p>}
        </div>

        <div className="flex gap-2.5 mb-5">
          <button
            onClick={() => onBookService(salonStaff[0]?.id || 'p2', activeSalon.id)}
            className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 font-semibold text-xs text-white transition active:scale-[0.98]"
          >
            Book Appointment
          </button>
          <a
            href={`tel:${activeSalon.phone}`}
            className="px-4 py-3 rounded-xl border border-zinc-800 text-zinc-300 font-semibold text-xs flex items-center justify-center transition hover:bg-zinc-900"
          >
            📞 Call Salon
          </a>
        </div>

        <div className="flex flex-col gap-4 text-xs">
          <div>
            <h4 className="font-bold text-zinc-300 mb-1">Hours</h4>
            <p className="text-zinc-400">{activeSalon.hours}</p>
          </div>

          <div>
            <h4 className="font-bold text-zinc-300 mb-1">Contact</h4>
            <p className="text-zinc-400">Phone: {activeSalon.phone}</p>
            <p className="text-zinc-400 mt-0.5">Website: {activeSalon.website}</p>
          </div>

          <div>
            <h4 className="font-bold text-zinc-300 mb-2">Our Techs ({salonStaff.length})</h4>
            <div className="flex flex-col gap-2">
              {salonStaff.map(staff => (
                <div
                  key={staff.id}
                  onClick={() => onBookService(staff.id, activeSalon.id)}
                  className="bg-zinc-900/40 border border-zinc-850 p-3 rounded-xl flex items-center justify-between cursor-pointer hover:border-zinc-800"
                >
                  <div className="flex items-center gap-3">
                    <img src={staff.avatar} alt={staff.name} className="w-10 h-10 rounded-full object-cover" />
                    <div>
                      <p className="text-xs font-semibold text-zinc-200">{staff.name}</p>
                      <p className="text-[10px] text-zinc-500">@{staff.username}</p>
                    </div>
                  </div>
                  <span className="text-rose-400 font-semibold text-[11px]">Book &rarr;</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-bold text-zinc-300 mb-1">Amenities</h4>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {activeSalon.amenities.map(a => (
                <span key={a} className="text-[10px] bg-zinc-900 border border-zinc-800 text-zinc-400 px-2 py-0.5 rounded">
                  ✨ {a}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Dynamic nail supply detail view
  if (activeSupplier) {
    return (
      <div className="flex flex-col h-full bg-zinc-950 px-4 pt-4 overflow-y-auto pb-10">
        <button onClick={onBack} className="self-start text-xs font-semibold text-zinc-400 border border-zinc-800 px-3 py-1.5 rounded-full mb-4">
          &larr; Back to Discovery
        </button>

        <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-5 mb-5 flex gap-4">
          <div className="w-16 h-16 rounded-xl bg-zinc-850 flex items-center justify-center text-rose-500 shrink-0">
            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-bold text-zinc-150 leading-tight">{activeSupplier.name}</h2>
            <p className="text-xs text-zinc-500 mt-1">{activeSupplier.address}</p>
            <div className="mt-2.5">
              <span className="text-[9px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2.5 py-0.5 rounded font-bold">
                {activeSupplier.isProfessionalOnly ? 'PROFESSIONAL LICENSED ONLY' : 'PUBLIC'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 mb-5">
          <button
            onClick={() => {
              alert(`Navigating to:\n${activeSupplier.address}`);
              db.recordEvent('supplier_directions_requested', { supplierId: activeSupplier.id });
            }}
            className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 font-semibold text-xs text-white transition active:scale-[0.98]"
          >
            🗺️ Get Directions
          </button>
          <a
            href={`tel:${activeSupplier.phone}`}
            className="px-4 py-3 rounded-xl border border-zinc-800 text-zinc-300 font-semibold text-xs flex items-center justify-center transition hover:bg-zinc-900"
          >
            📞 Call Store
          </a>
        </div>

        <div className="flex flex-col gap-4 text-xs">
          <div>
            <h4 className="font-bold text-zinc-300 mb-1">Store Hours</h4>
            <p className="text-zinc-400">{activeSupplier.hours}</p>
          </div>

          <div>
            <h4 className="font-bold text-zinc-300 mb-1">Product Categories Offered</h4>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {activeSupplier.categories.map(c => (
                <span key={c} className="text-[10px] bg-zinc-900/60 border border-zinc-800 text-zinc-300 px-2 py-0.5 rounded">
                  📦 {c}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-bold text-zinc-300 mb-1">Brands Stocked</h4>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {activeSupplier.brands.map(b => (
                <span key={b} className="text-[10px] bg-zinc-900/60 border border-zinc-800 text-zinc-300 px-2 py-0.5 rounded">
                  🏷️ {b}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
