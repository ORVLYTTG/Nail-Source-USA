import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyDraft, evaluateReadiness, type OnboardingDraft } from '../src/domain/onboarding.ts';

function completeDraft(): OnboardingDraft {
  const draft = createEmptyDraft('Taylor');
  draft.business = { ...draft.business, name: 'Polished Studio', addressLine1: '10 Main St', city: 'Boston', region: 'MA', postalCode: '02110', phone: '6175550100' };
  draft.services = [{ id: 'service-1', name: 'Manicure', priceCents: 3000, durationMinutes: 30, active: true }];
  draft.staff[0].serviceIds = ['service-1'];
  return draft;
}

test('empty business is not booking-ready', () => {
  const result = evaluateReadiness(createEmptyDraft());
  assert.equal(result.ready, false);
  assert.ok(result.blockers.some(blocker => blocker.code === 'BUSINESS_IDENTITY_INCOMPLETE'));
});

test('business and service without bookable staff is not ready', () => {
  const draft = completeDraft();
  draft.staff[0].bookable = false;
  assert.ok(evaluateReadiness(draft).blockers.some(blocker => blocker.code === 'NO_BOOKABLE_STAFF'));
});

test('staff without service eligibility is not ready', () => {
  const draft = completeDraft();
  draft.staff[0].serviceIds = [];
  assert.ok(evaluateReadiness(draft).blockers.some(blocker => blocker.code === 'NO_BOOKABLE_STAFF'));
});

test('missing schedule prevents readiness', () => {
  const draft = completeDraft();
  draft.hours = draft.hours.map(day => ({ ...day, isClosed: true }));
  assert.ok(evaluateReadiness(draft).blockers.some(blocker => blocker.code === 'MISSING_SCHEDULE'));
});

test('complete minimum setup becomes ready without activating the draft', () => {
  const draft = completeDraft();
  const result = evaluateReadiness(draft);
  assert.equal(result.ready, true);
  assert.equal(result.percentage, 100);
  assert.equal(draft.bookingEnabled, false);
});

test('multiple technicians remain supported', () => {
  const draft = completeDraft();
  draft.staff.push({ id: 'staff-2', displayName: 'Morgan', bookable: true, serviceIds: ['service-1'] });
  assert.equal(evaluateReadiness(draft).ready, true);
  assert.equal(draft.staff.filter(person => person.bookable).length, 2);
});
