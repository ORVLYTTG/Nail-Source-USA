import React, { useContext, useEffect, useState } from 'react';
import db from '../db/mockDb';
import { AuthContext } from '../context/auth-context';
import { BottomSheet } from '../components/BottomSheet';
import { PrimaryButton, SecondaryButton } from '../components/UI';
import { Service, Booking } from '../db/types';

import { marketplaceService } from '../services/marketplace';

interface BookingFlowProps {
  isOpen: boolean;
  onClose: () => void;
  targetTechId?: string;
  targetSalonId?: string;
  initialServiceId?: string;
  onSuccess: (booking: Booking) => void;
}

export const BookingFlow: React.FC<BookingFlowProps> = ({
  isOpen,
  onClose,
  targetTechId,
  targetSalonId,
  initialServiceId,
  onSuccess
}) => {
  const { user } = useContext(AuthContext);

  // Flow steps: 0 (Service), 1 (Date & Time), 2 (Review & Payout Rules), 3 (Confirmation status)
  const [step, setStep] = useState(0);

  const services = db.getServices();
  const profiles = db.getProfiles();

  // Find valid tech
  const defaultTech = profiles.find(p => p.id === targetTechId) || profiles[0];
  const [selectedService, setSelectedService] = useState<Service | null>(
    services.find(s => s.id === initialServiceId) || services[0]
  );
  const minimumDate = new Date();
  minimumDate.setDate(minimumDate.getDate() + 1);
  const minimumDateValue = [
    minimumDate.getFullYear(),
    String(minimumDate.getMonth() + 1).padStart(2, '0'),
    String(minimumDate.getDate()).padStart(2, '0')
  ].join('-');
  const [selectedDate, setSelectedDate] = useState(minimumDateValue);
  const [selectedTime, setSelectedTime] = useState('11:00');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [timeSlots, setTimeSlots] = useState<string[]>([]);
  const [loadingAvailability, setLoadingAvailability] = useState(false);

  useEffect(() => {
    let active = true;
    const loadAvailability = async () => {
      if (!selectedService) return;
      setLoadingAvailability(true);
      setErrorMessage(null);
      try {
        const slots = await marketplaceService.getAvailability(defaultTech.id, selectedService.id, selectedDate);
        if (!active) return;
        setTimeSlots(slots);
        setSelectedTime(current => slots.includes(current) ? current : (slots[0] || ''));
      } catch (err) {
        if (!active) return;
        setTimeSlots([]);
        setSelectedTime('');
        setErrorMessage(err instanceof Error ? err.message : 'Availability could not be loaded.');
      } finally {
        if (active) setLoadingAvailability(false);
      }
    };
    loadAvailability();
    return () => { active = false; };
  }, [defaultTech.id, selectedDate, selectedService]);

  const handleBookingConfirm = async () => {
    if (!selectedService || !selectedTime) return;

    // Create booking through rules
    try {
      setSubmitting(true);
      setErrorMessage(null);
      const booking = await marketplaceService.createBooking({
        customerId: user.id,
        customerName: user.name,
        professionalId: defaultTech.id,
        professionalName: defaultTech.name,
        salonId: targetSalonId || defaultTech.salonId,
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        date: selectedDate,
        startTime: selectedTime,
        durationMinutes: selectedService.durationMinutes,
        price: selectedService.price,
        deposit: selectedService.price * 0.2, // 20% deposit
        paymentStatus: 'DEPOSIT_PAID',
        bookingStatus: 'PENDING',
        notes,
        bookingSource: 'MARKETPLACE_ACQUIRED_BOOKING'
      });
      onSuccess(booking);
      setStep(0);
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMessage(err instanceof Error ? err.message : 'Booking could not be created. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title={`Book with ${defaultTech.name}`}>
      {step === 0 && (
        <div className="flex flex-col gap-4">
          <p className="text-xs text-zinc-500">Select a professional nail service to configure:</p>
          <div className="flex flex-col gap-2">
            {services.map(srv => (
              <div
                key={srv.id}
                onClick={() => setSelectedService(srv)}
                className={`p-3 rounded-xl border cursor-pointer transition flex justify-between items-center ${
                  selectedService?.id === srv.id
                    ? 'border-rose-500 bg-rose-500/5'
                    : 'border-zinc-800 bg-zinc-900/50 hover:bg-zinc-900'
                }`}
              >
                <div>
                  <h4 className="text-sm font-semibold text-zinc-200">{srv.name}</h4>
                  <p className="text-xs text-zinc-500 mt-0.5">{srv.durationMinutes} mins • {srv.category}</p>
                </div>
                <span className="text-sm font-bold text-rose-400">${srv.price}</span>
              </div>
            ))}
          </div>
          <PrimaryButton label="Choose Date & Time &rarr;" onClick={() => setStep(1)} />
        </div>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-4">
          <div>
            <label className="text-xs text-zinc-400 font-medium block mb-1.5">Choose Date</label>
            <input
              type="date"
              value={selectedDate}
              min={minimumDateValue}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-xl p-3 text-sm focus:outline-none focus:ring-1 focus:ring-rose-500"
            />
          </div>

          <div>
            <label className="text-xs text-zinc-400 font-medium block mb-1.5">Available Slots</label>
            <div className="grid grid-cols-3 gap-2">
              {timeSlots.map(time => (
                <button
                  key={time}
                  onClick={() => setSelectedTime(time)}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold border transition ${
                    selectedTime === time
                      ? 'border-rose-500 bg-rose-500/10 text-rose-400'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {time}
                </button>
              ))}
            </div>
            {loadingAvailability && <p className="mt-2 text-xs text-zinc-500">Checking availability…</p>}
            {!loadingAvailability && timeSlots.length === 0 && (
              <p className="mt-2 text-xs text-zinc-500">No verified times are available for this date.</p>
            )}
          </div>

          <div>
            <label className="text-xs text-zinc-400 font-medium block mb-1.5">Note to professional (Optional)</label>
            <textarea
              placeholder="E.g. preferred shape, chrome polish request..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-xl p-3 text-xs h-16 focus:outline-none focus:ring-1 focus:ring-rose-500"
            />
          </div>

          <div className="flex gap-2">
            <SecondaryButton label="Back" onClick={() => setStep(0)} />
            <PrimaryButton label="Review Details &rarr;" onClick={() => setStep(2)} disabled={!selectedTime || loadingAvailability} />
          </div>
        </div>
      )}

      {step === 2 && selectedService && (
        <div className="flex flex-col gap-4 text-xs">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex justify-between border-b border-zinc-850 pb-2">
              <span className="text-zinc-400">Service</span>
              <span className="text-zinc-200 font-medium">{selectedService.name}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-850 pb-2">
              <span className="text-zinc-400">Professional</span>
              <span className="text-zinc-200 font-medium">{defaultTech.name}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-850 pb-2">
              <span className="text-zinc-400">Date & Time</span>
              <span className="text-zinc-200 font-medium">{selectedDate} @ {selectedTime}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-850 pb-2">
              <span className="text-zinc-400">Service Fee</span>
              <span className="text-zinc-200 font-medium">${selectedService.price.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-b border-zinc-850 pb-2">
              <span className="text-zinc-400">Marketplace Fee</span>
              <span className="text-zinc-200 font-medium">$2.50</span>
            </div>
            <div className="flex justify-between pt-1 text-sm font-bold">
              <span className="text-zinc-300">Total Charged</span>
              <span className="text-rose-400">${(selectedService.price + 2.50).toFixed(2)}</span>
            </div>
          </div>

          <div className="bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl text-[11px] text-rose-300 leading-relaxed">
            📢 **Instant Deposit Policy:** ${(selectedService.price * 0.2).toFixed(2)} (20%) is held securely in escrow pending booking approval.
          </div>

          <div className="flex gap-2">
            <SecondaryButton label="Back" onClick={() => setStep(1)} />
            <PrimaryButton label={submitting ? 'Submitting…' : 'Confirm Booking Request'} onClick={handleBookingConfirm} disabled={submitting} />
          </div>
          {errorMessage && <p role="alert" className="text-xs text-red-400">{errorMessage}</p>}
        </div>
      )}
    </BottomSheet>
  );
};
