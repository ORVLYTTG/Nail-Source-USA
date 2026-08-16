export type OnboardingSection = 'business' | 'services' | 'staff' | 'hours';

export type OnboardingBlocker = {
  code: string;
  message: string;
  section: OnboardingSection;
};

export type BusinessDraft = {
  name: string;
  addressLine1: string;
  city: string;
  region: string;
  postalCode: string;
  phone: string;
  website: string;
  logoUrl: string;
  timezone: string;
};

export type ServiceDraft = {
  id: string;
  name: string;
  priceCents: number;
  durationMinutes: number;
  active: boolean;
};

export type StaffDraft = {
  id: string;
  displayName: string;
  bookable: boolean;
  serviceIds: string[];
};

export type DayHours = {
  weekday: number;
  isClosed: boolean;
  opensAt: string;
  closesAt: string;
};

export type OnboardingDraft = {
  businessId?: string;
  locationId?: string;
  business: BusinessDraft;
  services: ServiceDraft[];
  staff: StaffDraft[];
  hours: DayHours[];
  bookingEnabled: boolean;
};

export type Readiness = {
  ready: boolean;
  percentage: number;
  blockers: OnboardingBlocker[];
  checks: Record<'identity' | 'location' | 'services' | 'staff' | 'schedule' | 'configuration', boolean>;
};

export const COMMON_SERVICES = [
  ['Manicure', 3000, 30],
  ['Gel Manicure', 4500, 45],
  ['Pedicure', 4500, 45],
  ['Deluxe Pedicure', 6500, 60],
  ['Acrylic Full Set', 7000, 75],
  ['Acrylic Fill', 5000, 60],
  ['Gel-X', 7500, 75],
  ['Nail Art', 1500, 15],
  ['Polish Change', 2000, 20],
  ['Removal', 1500, 20],
] as const;

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function createEmptyDraft(ownerName = 'Owner'): OnboardingDraft {
  return {
    business: {
      name: '', addressLine1: '', city: '', region: '', postalCode: '', phone: '', website: '', logoUrl: '',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York',
    },
    services: [],
    staff: [{ id: crypto.randomUUID(), displayName: ownerName, bookable: true, serviceIds: [] }],
    hours: WEEKDAYS.map((_, weekday) => ({ weekday, isClosed: weekday === 0, opensAt: '10:00', closesAt: '19:00' })),
    bookingEnabled: false,
  };
}

export function evaluateReadiness(draft: OnboardingDraft): Readiness {
  const identity = draft.business.name.trim().length > 1;
  const location = [draft.business.addressLine1, draft.business.city, draft.business.region, draft.business.postalCode, draft.business.timezone]
    .every(value => value.trim().length > 0);
  const activeServices = draft.services.filter(service => service.active);
  const services = activeServices.length > 0 && activeServices.every(service => service.name.trim() && service.durationMinutes > 0 && service.priceCents >= 0);
  const serviceIds = new Set(activeServices.map(service => service.id));
  const staff = draft.staff.some(person => person.bookable && person.displayName.trim() && person.serviceIds.some(id => serviceIds.has(id)));
  const schedule = draft.hours.some(day => !day.isClosed && day.opensAt < day.closesAt);
  const configuration = Boolean(draft.business.timezone);
  const checks = { identity, location, services, staff, schedule, configuration };
  const blockers: OnboardingBlocker[] = [];
  if (!identity) blockers.push({ code: 'BUSINESS_IDENTITY_INCOMPLETE', message: 'Add your business name.', section: 'business' });
  if (!location) blockers.push({ code: 'LOCATION_INCOMPLETE', message: 'Add a complete business address.', section: 'business' });
  if (!services) blockers.push({ code: 'SERVICE_SETUP_INCOMPLETE', message: 'Add a service with a valid price and duration.', section: 'services' });
  if (!staff) blockers.push({ code: 'NO_BOOKABLE_STAFF', message: 'Choose who customers can book and the services they perform.', section: 'staff' });
  if (!schedule) blockers.push({ code: 'MISSING_SCHEDULE', message: 'Add business hours to start accepting appointments.', section: 'hours' });
  if (!configuration) blockers.push({ code: 'BOOKING_CONFIGURATION_INCOMPLETE', message: 'Confirm your business timezone.', section: 'business' });
  const completed = Object.values(checks).filter(Boolean).length;
  return { ready: blockers.length === 0, percentage: Math.round(completed * 100 / 6), blockers, checks };
}
