import { useContext, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Clock3, Plus, Sparkles, UserRound } from 'lucide-react';
import { AuthContext } from '../context/auth-context';
import {
  COMMON_SERVICES, WEEKDAYS, evaluateReadiness, type OnboardingDraft, type OnboardingSection,
} from '../domain/onboarding';
import { onboardingService } from '../services/onboarding';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const money = (cents: number) => (cents / 100).toFixed(2);
const uid = () => crypto.randomUUID();

export function BusinessOnboarding() {
  const { user } = useContext(AuthContext);
  const [draft, setDraft] = useState<OnboardingDraft | null>(null);
  const [open, setOpen] = useState<OnboardingSection>('business');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [error, setError] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);
  const loaded = useRef(false);
  const lastSaved = useRef('');

  useEffect(() => {
    onboardingService.load(user.name).then(({ draft: loadedDraft }) => {
      setDraft(loadedDraft);
      lastSaved.current = JSON.stringify(loadedDraft);
      loaded.current = true;
    }).catch(cause => setError(cause instanceof Error ? cause.message : 'Could not load setup.'));
  }, [user.name]);

  useEffect(() => {
    if (!draft || !loaded.current || draft.bookingEnabled || JSON.stringify(draft) === lastSaved.current) return;
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      onboardingService.save(draft).then(({ draft: saved }) => {
        lastSaved.current = JSON.stringify(saved);
        setDraft(saved);
        setSaveState('saved');
        setError('');
      }).catch(cause => {
        setSaveState('error');
        setError(cause instanceof Error ? cause.message : 'Changes were not saved.');
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [draft]);

  if (!draft) return <div className="grid h-full place-items-center text-sm text-zinc-400">Preparing your workspace…</div>;

  const readiness = evaluateReadiness(draft);
  const update = (recipe: (value: OnboardingDraft) => OnboardingDraft) => {
    setDraft(current => current ? recipe(current) : current);
    setSaveState('saving');
  };
  const setBusiness = (key: keyof OnboardingDraft['business'], value: string) =>
    update(current => ({ ...current, business: { ...current.business, [key]: value }, bookingEnabled: false }));
  const sectionReady = (section: OnboardingSection) => !readiness.blockers.some(blocker => blocker.section === section);

  const activate = async () => {
    if (!readiness.ready) {
      setOpen(readiness.blockers[0].section);
      return;
    }
    setSaveState('saving');
    try {
      const saved = await onboardingService.save(draft);
      lastSaved.current = JSON.stringify(saved.draft);
      const result = await onboardingService.activate(saved.draft);
      setDraft(result.draft);
      setSaveState('saved');
    } catch (cause) {
      setSaveState('error');
      setError(cause instanceof Error ? cause.message : 'Activation failed safely.');
    }
  };

  if (draft.bookingEnabled) {
    return (
      <main className="h-full overflow-y-auto bg-zinc-950 px-5 py-10">
        <div className="mx-auto flex min-h-[70vh] max-w-sm flex-col items-center justify-center text-center">
          <div className="mb-5 grid size-16 place-items-center rounded-full bg-emerald-400 text-zinc-950"><Check size={32} strokeWidth={3} /></div>
          <h1 className="text-3xl font-semibold tracking-tight">You’re ready for bookings.</h1>
          <p className="mt-3 text-sm leading-6 text-zinc-400">{draft.business.name} is live and customers can now find available appointments.</p>
          <div className="mt-8 grid w-full gap-3">
            <button className="min-h-12 rounded-2xl bg-white px-4 font-semibold text-zinc-950">View Business Profile</button>
            <button className="min-h-12 rounded-2xl border border-zinc-700 px-4 font-semibold">Test Booking</button>
            <button className="min-h-12 rounded-2xl px-4 font-semibold text-zinc-400">Manage Business</button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="h-full overflow-y-auto bg-zinc-950 pb-64">
      <header className="px-5 pb-5 pt-7">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-rose-400">Business setup</span>
          <span aria-live="polite" className={`text-xs ${saveState === 'error' ? 'text-rose-400' : 'text-zinc-500'}`}>
            {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved ✓' : saveState === 'error' ? 'Not saved — retry' : ''}
          </span>
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Welcome to Nail Source</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">Let’s get your business ready for bookings.</p>
      </header>

      {error && <button onClick={() => setDraft({ ...draft })} className="mx-5 mb-3 w-[calc(100%-2.5rem)] rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-left text-xs text-rose-300">{error} Tap to retry.</button>}

      <div className="space-y-3 px-4">
        <Section title="Business" summary={draft.business.name || 'Name, address and phone'} ready={sectionReady('business')} isOpen={open === 'business'} onToggle={() => setOpen(open === 'business' ? 'services' : 'business')}>
          <div className="grid gap-3">
            <Field label="Business name" value={draft.business.name} autoComplete="organization" onChange={value => setBusiness('name', value)} />
            <Field label="Street address" value={draft.business.addressLine1} autoComplete="street-address" onChange={value => setBusiness('addressLine1', value)} />
            <div className="grid grid-cols-[1fr_74px] gap-2">
              <Field label="City" value={draft.business.city} autoComplete="address-level2" onChange={value => setBusiness('city', value)} />
              <Field label="State" value={draft.business.region} autoComplete="address-level1" onChange={value => setBusiness('region', value)} />
            </div>
            <Field label="ZIP code" value={draft.business.postalCode} inputMode="numeric" autoComplete="postal-code" onChange={value => setBusiness('postalCode', value)} />
            <Field label="Phone" value={draft.business.phone} inputMode="tel" autoComplete="tel" onChange={value => setBusiness('phone', value)} />
            <details className="group rounded-xl border border-zinc-800 p-3">
              <summary className="cursor-pointer list-none text-sm font-medium text-zinc-300">Optional details <span className="text-zinc-600">— website & logo</span></summary>
              <div className="mt-3 grid gap-3">
                <Field label="Website" value={draft.business.website} inputMode="url" autoComplete="url" onChange={value => setBusiness('website', value)} />
                <Field label="Logo or photo URL" value={draft.business.logoUrl} inputMode="url" onChange={value => setBusiness('logoUrl', value)} />
              </div>
            </details>
            <p className="text-[11px] leading-5 text-zinc-500">Already listed? Secure claim verification is required before ownership can change. This setup never auto-claims a business.</p>
          </div>
        </Section>

        <Section title="Services" summary={draft.services.length ? `${draft.services.filter(s => s.active).length} services` : 'Add what customers can book'} ready={sectionReady('services')} isOpen={open === 'services'} onToggle={() => setOpen(open === 'services' ? 'staff' : 'services')}>
          <div className="space-y-3">
            {draft.services.map((service, index) => (
              <div key={service.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3">
                <div className="flex gap-2">
                  <input aria-label={`Service ${index + 1} name`} className="min-w-0 flex-1 bg-transparent font-medium outline-none" value={service.name} onChange={event => update(current => ({ ...current, services: current.services.map(item => item.id === service.id ? { ...item, name: event.target.value } : item) }))} />
                  <button aria-label={`Remove ${service.name}`} className="min-h-11 px-2 text-xs text-zinc-500" onClick={() => update(current => ({ ...current, services: current.services.filter(item => item.id !== service.id), staff: current.staff.map(person => ({ ...person, serviceIds: person.serviceIds.filter(id => id !== service.id) })) }))}>Remove</button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="rounded-xl bg-zinc-900 px-3 py-2 text-[10px] uppercase text-zinc-500">Price<input aria-label={`${service.name} price`} type="number" min="0" step="1" className="mt-1 w-full bg-transparent text-base text-white outline-none" value={money(service.priceCents)} onChange={event => update(current => ({ ...current, services: current.services.map(item => item.id === service.id ? { ...item, priceCents: Math.max(0, Math.round(Number(event.target.value) * 100)) } : item) }))} /></label>
                  <label className="rounded-xl bg-zinc-900 px-3 py-2 text-[10px] uppercase text-zinc-500">Minutes<input aria-label={`${service.name} duration`} type="number" min="5" step="5" className="mt-1 w-full bg-transparent text-base text-white outline-none" value={service.durationMinutes} onChange={event => update(current => ({ ...current, services: current.services.map(item => item.id === service.id ? { ...item, durationMinutes: Number(event.target.value) } : item) }))} /></label>
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => update(current => ({ ...current, services: [...current.services, { id: uid(), name: 'New service', priceCents: 0, durationMinutes: 30, active: true }] }))} className="min-h-12 rounded-xl border border-zinc-700 text-sm font-semibold"><Plus className="mr-1 inline" size={16} /> Add service</button>
              <button onClick={() => setShowTemplates(value => !value)} className="min-h-12 rounded-xl bg-rose-500/10 text-sm font-semibold text-rose-300"><Sparkles className="mr-1 inline" size={16} /> Quick add</button>
            </div>
            {showTemplates && <div className="flex flex-wrap gap-2 pt-1">{COMMON_SERVICES.filter(([name]) => !draft.services.some(service => service.name === name)).map(([name, priceCents, durationMinutes]) => <button key={name} onClick={() => update(current => ({ ...current, services: [...current.services, { id: uid(), name, priceCents, durationMinutes, active: true }] }))} className="min-h-11 rounded-full border border-zinc-700 px-3 text-xs">+ {name}</button>)}</div>}
          </div>
        </Section>

        <Section title="Who takes appointments?" summary={`${draft.staff.filter(person => person.bookable).length} bookable professional${draft.staff.filter(person => person.bookable).length === 1 ? '' : 's'}`} ready={sectionReady('staff')} isOpen={open === 'staff'} onToggle={() => setOpen(open === 'staff' ? 'hours' : 'staff')}>
          <div className="space-y-3">
            {draft.staff.map(person => (
              <div key={person.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-3">
                <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-zinc-800"><UserRound size={18} /></span><input aria-label="Professional display name" value={person.displayName} onChange={event => update(current => ({ ...current, staff: current.staff.map(item => item.id === person.id ? { ...item, displayName: event.target.value } : item) }))} className="min-w-0 flex-1 bg-transparent font-medium outline-none" /><label className="text-xs text-zinc-400"><input type="checkbox" checked={person.bookable} onChange={event => update(current => ({ ...current, staff: current.staff.map(item => item.id === person.id ? { ...item, bookable: event.target.checked } : item) }))} className="mr-2 size-4 align-middle accent-rose-500" />Bookable</label></div>
                <p className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Services they perform</p>
                <div className="flex flex-wrap gap-2">{draft.services.filter(service => service.active).map(service => { const selected = person.serviceIds.includes(service.id); return <button key={service.id} aria-pressed={selected} onClick={() => update(current => ({ ...current, staff: current.staff.map(item => item.id === person.id ? { ...item, serviceIds: selected ? item.serviceIds.filter(id => id !== service.id) : [...item.serviceIds, service.id] } : item) }))} className={`min-h-11 rounded-full border px-3 text-xs ${selected ? 'border-rose-400 bg-rose-500/15 text-rose-200' : 'border-zinc-700 text-zinc-400'}`}>{selected && <Check className="mr-1 inline" size={13} />}{service.name}</button>; })}</div>
              </div>
            ))}
            <button onClick={() => update(current => ({ ...current, staff: [...current.staff, { id: uid(), displayName: 'New technician', bookable: true, serviceIds: current.services.filter(service => service.active).map(service => service.id) }] }))} className="min-h-12 w-full rounded-xl border border-zinc-700 text-sm font-semibold"><Plus className="mr-1 inline" size={16} /> Add another technician</button>
          </div>
        </Section>

        <Section title="Hours" summary={hoursSummary(draft)} ready={sectionReady('hours')} isOpen={open === 'hours'} onToggle={() => setOpen(open === 'hours' ? 'business' : 'hours')}>
          <div className="space-y-2">
            {draft.hours.map(day => <div key={day.weekday} className="grid min-h-14 grid-cols-[74px_1fr] items-center gap-2 border-b border-zinc-800/70 last:border-0"><span className="text-sm font-medium">{WEEKDAYS[day.weekday].slice(0, 3)}</span>{day.isClosed ? <button className="min-h-11 text-left text-sm text-zinc-500" onClick={() => update(current => ({ ...current, hours: current.hours.map(item => item.weekday === day.weekday ? { ...item, isClosed: false } : item) }))}>Closed · tap to open</button> : <div className="flex items-center gap-2"><input aria-label={`${WEEKDAYS[day.weekday]} opens`} type="time" value={day.opensAt} onChange={event => update(current => ({ ...current, hours: current.hours.map(item => item.weekday === day.weekday ? { ...item, opensAt: event.target.value } : item) }))} className="min-h-11 min-w-0 flex-1 rounded-lg bg-zinc-900 px-2 text-xs" /><span className="text-zinc-600">–</span><input aria-label={`${WEEKDAYS[day.weekday]} closes`} type="time" value={day.closesAt} onChange={event => update(current => ({ ...current, hours: current.hours.map(item => item.weekday === day.weekday ? { ...item, closesAt: event.target.value } : item) }))} className="min-h-11 min-w-0 flex-1 rounded-lg bg-zinc-900 px-2 text-xs" /><button aria-label={`Close ${WEEKDAYS[day.weekday]}`} onClick={() => update(current => ({ ...current, hours: current.hours.map(item => item.weekday === day.weekday ? { ...item, isClosed: true } : item) }))} className="min-h-11 px-1 text-xs text-zinc-500">Close</button></div>}</div>)}
            <button onClick={() => { const monday = draft.hours.find(day => day.weekday === 1)!; update(current => ({ ...current, hours: current.hours.map(day => day.weekday >= 1 && day.weekday <= 5 ? { ...monday, weekday: day.weekday } : day) })); }} className="min-h-12 w-full rounded-xl bg-zinc-800 text-sm font-semibold"><Clock3 className="mr-2 inline" size={16} /> Apply Monday to weekdays</button>
            <p className="pt-2 text-xs leading-5 text-zinc-500">Days off, holidays, and blocked periods can be added later from your schedule.</p>
          </div>
        </Section>
      </div>

      <div className="fixed inset-x-0 bottom-16 z-30 mx-auto max-w-md border-t border-zinc-800 bg-zinc-950/95 p-4 backdrop-blur">
        <div className="mb-3 flex items-end justify-between"><div><p className="text-xs text-zinc-500">Booking readiness</p><p className="mt-0.5 text-sm font-semibold">{readiness.ready ? 'Ready to go' : readiness.blockers[0]?.message}</p></div><span className="text-2xl font-semibold">{readiness.percentage}%</span></div>
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className="h-full rounded-full bg-rose-500 transition-all" style={{ width: `${readiness.percentage}%` }} /></div>
        <button onClick={activate} className={`min-h-12 w-full rounded-2xl font-semibold transition ${readiness.ready ? 'bg-white text-zinc-950' : 'bg-zinc-800 text-zinc-400'}`}>{readiness.ready ? 'Start Taking Bookings' : `Add ${readiness.blockers[0]?.section === 'staff' ? 'Bookable Staff' : readiness.blockers[0]?.section === 'hours' ? 'Hours' : readiness.blockers[0]?.section === 'services' ? 'Services' : 'Business Info'}`}</button>
      </div>
    </main>
  );
}

function Section({ title, summary, ready, isOpen, onToggle, children }: { title: string; summary: string; ready: boolean; isOpen: boolean; onToggle: () => void; children: React.ReactNode }) {
  return <section className="overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/65"><button onClick={onToggle} aria-expanded={isOpen} className="flex min-h-[76px] w-full items-center gap-3 px-4 text-left"><span className={`grid size-7 shrink-0 place-items-center rounded-full ${ready ? 'bg-emerald-400 text-zinc-950' : 'bg-zinc-800 text-zinc-500'}`}>{ready ? <Check size={15} strokeWidth={3} /> : <span className="size-2 rounded-full bg-current" />}</span><span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="mt-0.5 block truncate text-xs text-zinc-500">{summary}</span></span>{isOpen ? <ChevronUp size={18} className="text-zinc-500" /> : <ChevronDown size={18} className="text-zinc-500" />}</button>{isOpen && <div className="border-t border-zinc-800 px-4 pb-4 pt-4">{children}</div>}</section>;
}

function Field({ label, value, onChange, ...props }: { label: string; value: string; onChange: (value: string) => void } & Pick<React.InputHTMLAttributes<HTMLInputElement>, 'inputMode' | 'autoComplete'>) {
  return <label className="block rounded-xl bg-zinc-950 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">{label}<input {...props} value={value} onChange={event => onChange(event.target.value)} className="mt-1 min-h-7 w-full bg-transparent text-base font-normal normal-case tracking-normal text-white outline-none placeholder:text-zinc-700" /></label>;
}

function hoursSummary(draft: OnboardingDraft) {
  const open = draft.hours.filter(day => !day.isClosed);
  if (!open.length) return 'Add your working hours';
  const first = open[0];
  return `${open.length} days · ${first.opensAt}–${first.closesAt}`;
}
