import React, { useContext, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { AuthContext } from './context/auth-context';
import { HomeTab } from './tabs/HomeTab';
import { ExploreTab } from './tabs/ExploreTab';
import { BookingsTab } from './tabs/BookingsTab';
import { ProfileTab } from './tabs/ProfileTab';
import { AdminControlCenter } from './tabs/AdminTab';
import { DetailViews } from './tabs/DetailViews';
import { BookingFlow } from './components/BookingFlow';
import { BusinessOnboarding } from './components/BusinessOnboarding';
import { Booking, PortfolioItem } from './db/types';

const MainLayout: React.FC = () => {
  const { user } = useContext(AuthContext);
  const [activeTab, setActiveTab] = useState<'HOME' | 'EXPLORE' | 'BOOKINGS' | 'PROFILE' | 'BUSINESS' | 'ADMIN'>('HOME');

  // Detail View selectors
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedSalonId, setSelectedSalonId] = useState<string | null>(null);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);

  // Booking Flow modal settings
  const [bookingFlowOpen, setBookingFlowOpen] = useState(false);
  const [bookingTechId, setBookingTechId] = useState<string | undefined>(undefined);
  const [bookingSalonId, setBookingSalonId] = useState<string | undefined>(undefined);
  const [bookingServiceId, setBookingServiceId] = useState<string | undefined>(undefined);

  // Notifications/Toasts helper
  const [notification, setNotification] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  const handleBookingSuccess = (booking: Booking) => {
    triggerToast(`🎉 Booking request submitted to ${booking.professionalName}. Total: $${booking.total.toFixed(2)}`);
  };

  const handleExploreAction = (action: 'BOOK' | 'NEAR_ME' | 'AVAILABLE_TODAY') => {
    setActiveTab('EXPLORE');
    if (action === 'BOOK') {
      setSelectedProfileId(null);
      setSelectedSalonId(null);
      setSelectedSupplierId(null);
    }
  };

  const handleBookLook = (look: PortfolioItem) => {
    setBookingTechId(look.professionalId);
    setBookingServiceId(look.serviceId);
    setBookingFlowOpen(true);
  };

  const handleBookService = (techId: string, salonId?: string) => {
    setBookingTechId(techId);
    setBookingSalonId(salonId);
    setBookingServiceId(undefined);
    setBookingFlowOpen(true);
  };

  return (
    <div className="flex justify-center min-h-screen bg-neutral-950 font-sans text-zinc-50 select-none">
      {/* Mobile Device Mock Shell Frame */}
      <div className="w-full max-w-md bg-zinc-950 border-x border-zinc-900 flex flex-col relative shadow-2xl h-screen overflow-hidden">
        {/* Top Header Panel Status bar */}
        <div className="px-5 py-3.5 bg-zinc-950 border-b border-zinc-900/60 flex justify-between items-center z-20">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-pulse" />
            <span className="text-xs font-bold tracking-tight text-zinc-200">Nails Source USA</span>
          </div>
          <div className="text-[10px] text-zinc-500 font-medium">
            Active: {user.name} ({user.roles[0]})
          </div>
        </div>

        {/* Global Toast Alert banner */}
        {notification && (
          <div className="absolute top-16 left-4 right-4 bg-zinc-900 border border-emerald-500/30 text-emerald-400 p-3.5 rounded-xl z-50 shadow-xl flex items-center gap-2.5 animate-in fade-in slide-in-from-top-4 duration-300">
            <span className="text-sm">🔔</span>
            <p className="text-xs font-semibold leading-normal">{notification}</p>
          </div>
        )}

        {/* Dynamic Detail Modal Switcher override or normal tabs */}
        <div className="flex-1 overflow-hidden relative">
          {selectedProfileId || selectedSalonId || selectedSupplierId ? (
            <DetailViews
              selectedProfileId={selectedProfileId}
              selectedSalonId={selectedSalonId}
              selectedSupplierId={selectedSupplierId}
              onBack={() => {
                setSelectedProfileId(null);
                setSelectedSalonId(null);
                setSelectedSupplierId(null);
              }}
              onBookService={handleBookService}
              onBookLook={handleBookLook}
            />
          ) : (
            <>
              {activeTab === 'HOME' && <HomeTab onSelectAction={handleExploreAction} />}
              {activeTab === 'EXPLORE' && (
                <ExploreTab
                  onSelectProfile={(id) => { setSelectedProfileId(id); setSelectedSalonId(null); setSelectedSupplierId(null); }}
                  onSelectSalon={(id) => { setSelectedSalonId(id); setSelectedProfileId(null); setSelectedSupplierId(null); }}
                  onSelectSupplier={(id) => { setSelectedSupplierId(id); setSelectedProfileId(null); setSelectedSalonId(null); }}
                  onBookLook={handleBookLook}
                />
              )}
              {activeTab === 'BOOKINGS' && <BookingsTab />}
              {activeTab === 'PROFILE' && <ProfileTab />}
              {activeTab === 'BUSINESS' && <BusinessOnboarding />}
              {activeTab === 'ADMIN' && <AdminControlCenter />}
            </>
          )}
        </div>

        {/* Bottom Tab Navigation Bar */}
        <div className="h-16 bg-zinc-950 border-t border-zinc-900/80 px-4 flex justify-around items-center z-20">
          <button
            onClick={() => { setActiveTab('HOME'); setSelectedProfileId(null); setSelectedSalonId(null); setSelectedSupplierId(null); }}
            className={`flex flex-col items-center gap-1.5 transition ${activeTab === 'HOME' ? 'text-rose-500' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <span className="text-lg">🏠</span>
            <span className="text-[10px] font-semibold">Home</span>
          </button>

          <button
            onClick={() => { setActiveTab('EXPLORE'); setSelectedProfileId(null); setSelectedSalonId(null); setSelectedSupplierId(null); }}
            className={`flex flex-col items-center gap-1.5 transition ${activeTab === 'EXPLORE' ? 'text-rose-500' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <span className="text-lg">✨</span>
            <span className="text-[10px] font-semibold">Explore</span>
          </button>

          <button
            onClick={() => { setActiveTab('BOOKINGS'); setSelectedProfileId(null); setSelectedSalonId(null); setSelectedSupplierId(null); }}
            className={`flex flex-col items-center gap-1.5 transition ${activeTab === 'BOOKINGS' ? 'text-rose-500' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <span className="text-lg">🗓️</span>
            <span className="text-[10px] font-semibold">Bookings</span>
          </button>

          <button
            onClick={() => { setActiveTab('PROFILE'); setSelectedProfileId(null); setSelectedSalonId(null); setSelectedSupplierId(null); }}
            className={`flex flex-col items-center gap-1.5 transition ${activeTab === 'PROFILE' ? 'text-rose-500' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <span className="text-lg">👤</span>
            <span className="text-[10px] font-semibold">Profile</span>
          </button>

          {user.roles.includes('ADMIN') && (
            <button
              onClick={() => { setActiveTab('ADMIN'); setSelectedProfileId(null); setSelectedSalonId(null); setSelectedSupplierId(null); }}
              className={`flex flex-col items-center gap-1.5 transition ${activeTab === 'ADMIN' ? 'text-rose-500' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              <span>⚙️</span>
              <span className="text-[10px] font-semibold">Admin</span>
            </button>
          )}
          {(user.roles.includes('SALON_OWNER') || user.roles.includes('INDEPENDENT_NAIL_TECH')) && (
            <button
              onClick={() => { setActiveTab('BUSINESS'); setSelectedProfileId(null); setSelectedSalonId(null); setSelectedSupplierId(null); }}
              className={`flex flex-col items-center gap-1.5 transition ${activeTab === 'BUSINESS' ? 'text-rose-500' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              <span>🏪</span>
              <span className="text-[10px] font-semibold">Business</span>
            </button>
          )}
        </div>

        {/* Global booking sheet modal portal */}
        {bookingFlowOpen && (
          <BookingFlow
            isOpen={bookingFlowOpen}
            onClose={() => setBookingFlowOpen(false)}
            targetTechId={bookingTechId}
            targetSalonId={bookingSalonId}
            initialServiceId={bookingServiceId}
            onSuccess={handleBookingSuccess}
          />
        )}
      </div>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <MainLayout />
    </AuthProvider>
  );
}

export default App;
