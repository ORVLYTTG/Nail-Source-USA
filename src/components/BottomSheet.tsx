import React from 'react';

interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />
      {/* Sheet Content */}
      <div className="relative w-full max-w-md bg-zinc-950 border-t border-zinc-800/80 rounded-t-3xl p-6 pb-8 z-10 shadow-2xl animate-in slide-in-from-bottom duration-300">
        {/* Pull handle */}
        <div className="w-12 h-1.5 bg-zinc-800 rounded-full mx-auto mb-4 cursor-pointer" onClick={onClose} />

        {title && (
          <div className="flex justify-between items-center mb-5">
            <h3 className="text-lg font-bold tracking-tight text-zinc-100">{title}</h3>
            <button onClick={onClose} className="p-1 text-zinc-500 hover:text-zinc-300 rounded-full hover:bg-zinc-900 transition">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        <div className="max-h-[70vh] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
};
