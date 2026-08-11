import React, { useState, useEffect } from 'react';
import db from '../db/mockDb';
import { ProfessionalProfile, Salon, Supplier, PortfolioItem } from '../db/types';
import { SearchBar, FilterChip } from '../components/UI';
import { ProfessionalCard, SalonCard, SupplierCard, PortfolioCard } from '../components/Cards';
import { marketplaceService } from '../services/marketplace';

export const ExploreTab: React.FC<{
  onSelectProfile: (id: string) => void;
  onSelectSalon: (id: string) => void;
  onSelectSupplier: (id: string) => void;
  onBookLook: (look: PortfolioItem) => void;
}> = ({ onSelectProfile, onSelectSalon, onSelectSupplier, onBookLook }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'LOOKS' | 'PROS' | 'SALONS' | 'SUPPLIERS'>('LOOKS');

  // Filters
  const [filterProOnly, setFilterProOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'LIST' | 'MAP'>('LIST');

  // Load and filter data from marketplaceService
  const [profiles, setProfiles] = useState<ProfessionalProfile[]>([]);
  const [salons, setSalons] = useState<Salon[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadMarketplaceData = async () => {
      try {
        setLoading(true);
        const [p, s, sup] = await Promise.all([
          marketplaceService.getProfessionals(),
          marketplaceService.getSalons(),
          marketplaceService.getSuppliers()
        ]);
        setProfiles(p);
        setSalons(s);
        setSuppliers(sup);
        setPortfolio(db.getPortfolio());
      } catch (err) {
        console.error("Failed to load marketplace details", err);
      } finally {
        setLoading(false);
      }
    };
    loadMarketplaceData();
  }, []);

  const handleSearch = (val: string) => {
    setSearchQuery(val);
    db.recordEvent('search_performed', { query: val });
  };

  const filteredPortfolio = portfolio.filter(item =>
    item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const filteredProfiles = profiles.filter(prof =>
    prof.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    prof.bio.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredSalons = salons.filter(salon => {
    const matchesSearch = salon.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      salon.address.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  const filteredSuppliers = suppliers.filter(supplier => {
    const matchesSearch = supplier.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      supplier.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
      supplier.brands.some(b => b.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesPro = !filterProOnly || supplier.isProfessionalOnly;
    return matchesSearch && matchesPro;
  });

  return (
    <div className="flex flex-col h-full bg-zinc-950">
      {/* Header / Search */}
      <div className="px-4 pt-4 pb-2 border-b border-zinc-900 flex flex-col gap-3">
        <div className="flex justify-between items-center">
          <h1 className="text-xl font-bold tracking-tight text-zinc-100">Discovery</h1>
          <button
            onClick={() => setViewMode(v => v === 'LIST' ? 'MAP' : 'LIST')}
            className="text-xs font-semibold text-rose-400 border border-rose-500/20 px-3 py-1.5 rounded-full hover:bg-rose-500/5 transition"
          >
            {viewMode === 'LIST' ? '🗺️ Map View' : '📋 List View'}
          </button>
        </div>

        <SearchBar value={searchQuery} onChange={handleSearch} />

        {/* Tab selection */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
          <FilterChip label="✨ Looks" active={activeTab === 'LOOKS'} onClick={() => setActiveTab('LOOKS')} />
          <FilterChip label="💅 Techs" active={activeTab === 'PROS'} onClick={() => setActiveTab('PROS')} />
          <FilterChip label="🏠 Salons" active={activeTab === 'SALONS'} onClick={() => setActiveTab('SALONS')} />
          <FilterChip label="📦 Supplies" active={activeTab === 'SUPPLIERS'} onClick={() => setActiveTab('SUPPLIERS')} />
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="flex flex-col gap-4 animate-pulse">
            <div className="h-28 bg-zinc-900 rounded-2xl" />
            <div className="h-28 bg-zinc-900 rounded-2xl" />
            <div className="h-28 bg-zinc-900 rounded-2xl" />
          </div>
        ) : viewMode === 'MAP' ? (
          // Dynamic Mock Map View
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 h-[400px] flex flex-col items-center justify-center text-center gap-3 relative overflow-hidden">
            {/* Grid Pattern Grid */}
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]" />

            {/* Markers */}
            <div className="relative z-10 flex flex-col items-center">
              <span className="text-4xl animate-bounce mb-3">📍</span>
              <p className="font-semibold text-zinc-200 text-sm">Interactive Map View</p>
              <p className="text-xs text-zinc-500 max-w-xs mt-1">Showing search locations around Boston, MA. Tap any destination to view details.</p>
            </div>

            <div className="relative z-10 w-full flex flex-col gap-2 mt-4 max-h-[160px] overflow-y-auto">
              {activeTab === 'PROS' && filteredProfiles.map(p => (
                <div key={p.id} onClick={() => onSelectProfile(p.id)} className="bg-zinc-950/80 border border-zinc-850 p-2.5 rounded-lg flex items-center justify-between cursor-pointer hover:border-rose-500/40 text-left">
                  <div>
                    <p className="text-xs font-semibold text-zinc-300">{p.name}</p>
                    <p className="text-[10px] text-zinc-500">📍 {p.location.address}</p>
                  </div>
                  <span className="text-xs text-rose-400">Visit &rarr;</span>
                </div>
              ))}
              {activeTab === 'SALONS' && filteredSalons.map(s => (
                <div key={s.id} onClick={() => onSelectSalon(s.id)} className="bg-zinc-950/80 border border-zinc-850 p-2.5 rounded-lg flex items-center justify-between cursor-pointer hover:border-rose-500/40 text-left">
                  <div>
                    <p className="text-xs font-semibold text-zinc-300">{s.name}</p>
                    <p className="text-[10px] text-zinc-500">📍 {s.address}</p>
                  </div>
                  <span className="text-xs text-rose-400">Visit &rarr;</span>
                </div>
              ))}
              {activeTab === 'SUPPLIERS' && filteredSuppliers.map(s => (
                <div key={s.id} onClick={() => onSelectSupplier(s.id)} className="bg-zinc-950/80 border border-zinc-850 p-2.5 rounded-lg flex items-center justify-between cursor-pointer hover:border-rose-500/40 text-left">
                  <div>
                    <p className="text-xs font-semibold text-zinc-300">{s.name}</p>
                    <p className="text-[10px] text-zinc-500">📍 {s.address}</p>
                  </div>
                  <span className="text-xs text-rose-400">Visit &rarr;</span>
                </div>
              ))}
              {activeTab === 'LOOKS' && (
                <p className="text-xs text-zinc-500">Map view is not applicable for portfolios/looks.</p>
              )}
            </div>
          </div>
        ) : (
          // List View
          <div className="flex flex-col gap-4">
            {activeTab === 'LOOKS' && (
              <div className="grid grid-cols-2 gap-3">
                {filteredPortfolio.map(item => (
                  <PortfolioCard key={item.id} item={item} onClick={() => onBookLook(item)} />
                ))}
              </div>
            )}

            {activeTab === 'PROS' && (
              <div className="flex flex-col gap-3">
                {filteredProfiles.map(prof => (
                  <ProfessionalCard key={prof.id} profile={prof} onClick={() => onSelectProfile(prof.id)} />
                ))}
              </div>
            )}

            {activeTab === 'SALONS' && (
              <div className="flex flex-col gap-3">
                {filteredSalons.map(salon => (
                  <SalonCard key={salon.id} salon={salon} onClick={() => onSelectSalon(salon.id)} />
                ))}
              </div>
            )}

            {activeTab === 'SUPPLIERS' && (
              <div className="flex flex-col gap-3">
                <div className="flex gap-2 items-center mb-1">
                  <input
                    type="checkbox"
                    id="pro-only"
                    checked={filterProOnly}
                    onChange={(e) => setFilterProOnly(e.target.checked)}
                    className="accent-rose-500 rounded border-zinc-800 bg-zinc-900 text-rose-500 focus:ring-rose-500/30"
                  />
                  <label htmlFor="pro-only" className="text-xs text-zinc-400">Show Professional-Only stores</label>
                </div>
                {filteredSuppliers.map(supplier => (
                  <SupplierCard key={supplier.id} supplier={supplier} onClick={() => onSelectSupplier(supplier.id)} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
