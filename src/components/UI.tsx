import React from 'react';

// Common dynamic components for premium dark UI look

export const PrimaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }> = ({ label, className = '', ...props }) => (
  <button
    {...props}
    className={`w-full py-3.5 px-6 rounded-xl font-medium tracking-wide bg-rose-600 text-white hover:bg-rose-500 active:scale-[0.98] transition duration-200 focus:outline-none focus:ring-2 focus:ring-rose-500/40 disabled:opacity-50 disabled:pointer-events-none ${className}`}
  >
    {label}
  </button>
);

export const SecondaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }> = ({ label, className = '', ...props }) => (
  <button
    {...props}
    className={`w-full py-3.5 px-6 rounded-xl font-medium tracking-wide bg-zinc-900 border border-zinc-800 text-zinc-200 hover:bg-zinc-850 active:scale-[0.98] transition duration-200 focus:outline-none focus:ring-2 focus:ring-zinc-700 disabled:opacity-50 disabled:pointer-events-none ${className}`}
  >
    {label}
  </button>
);

export const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ReactNode }> = ({ icon, className = '', ...props }) => (
  <button
    {...props}
    className={`p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition duration-200 ${className}`}
  >
    {icon}
  </button>
);

export const SearchBar: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string }> = ({ value, onChange, placeholder = 'Search nails, techs or salons...' }) => (
  <div className="relative w-full">
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full bg-zinc-900 border border-zinc-800 text-zinc-150 rounded-xl py-3 pl-11 pr-4 text-sm placeholder-zinc-500 focus:outline-none focus:border-rose-500/50 focus:ring-1 focus:ring-rose-500/30 transition duration-200"
    />
    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500">
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
    </div>
  </div>
);

export const FilterChip: React.FC<{ label: string; active: boolean; onClick: () => void }> = ({ label, active, onClick }) => (
  <button
    onClick={onClick}
    className={`whitespace-nowrap px-4 py-1.5 rounded-full text-xs font-medium border transition duration-200 ${
      active
        ? 'bg-rose-500/10 border-rose-500/40 text-rose-400'
        : 'bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:bg-zinc-850 hover:text-zinc-300'
    }`}
  >
    {label}
  </button>
);

export const Rating: React.FC<{ value: number; count?: number }> = ({ value, count }) => (
  <div className="flex items-center gap-1">
    <svg className="w-4 h-4 text-amber-500 fill-amber-500" viewBox="0 0 20 20" fill="currentColor">
      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
    </svg>
    <span className="text-xs font-semibold text-zinc-200">{value.toFixed(2)}</span>
    {count !== undefined && <span className="text-xs text-zinc-500">({count})</span>}
  </div>
);

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const styles: Record<string, string> = {
    CONFIRMED: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    PENDING: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    IN_PROGRESS: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    COMPLETED: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
    CANCELLED: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    URGENT: 'bg-rose-500/15 text-rose-400 border-rose-500/30 font-bold',
    IMPORTANT: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    FYI: 'bg-zinc-800 text-zinc-400 border-zinc-700'
  };
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${styles[status] || 'bg-zinc-900 border-zinc-800 text-zinc-300'}`}>
      {status.replace('_', ' ')}
    </span>
  );
};
