import { isLocalDemoMode, supabase } from '../lib/supabase';
import { createEmptyDraft, evaluateReadiness, type OnboardingDraft, type Readiness } from '../domain/onboarding';

const STORAGE_KEY = 'nail-source:onboarding-draft';

type OnboardingResponse = { draft: OnboardingDraft; readiness: Readiness };
type Envelope<T> = { ok: boolean; data?: T; error?: { message: string } };

async function invoke<T>(operation: 'get' | 'save' | 'activate', draft?: OnboardingDraft): Promise<T> {
  const { data, error } = await supabase.functions.invoke<Envelope<T>>('business-onboarding-api', {
    body: { operation, businessId: draft?.businessId, draft },
    headers: operation === 'get' ? undefined : { 'idempotency-key': crypto.randomUUID() },
  });
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.error?.message || 'Onboarding request failed.');
  return data.data as T;
}

export const onboardingService = {
  async load(ownerName: string): Promise<OnboardingResponse> {
    if (!isLocalDemoMode) {
      const result = await invoke<{ draft: OnboardingDraft | null; readiness: Readiness | null }>('get');
      if (!result.draft) {
        const draft = createEmptyDraft(ownerName);
        return { draft, readiness: evaluateReadiness(draft) };
      }
      return { draft: result.draft, readiness: result.readiness ?? evaluateReadiness(result.draft) };
    }
    const stored = localStorage.getItem(STORAGE_KEY);
    const draft = stored ? JSON.parse(stored) as OnboardingDraft : createEmptyDraft(ownerName);
    return { draft, readiness: evaluateReadiness(draft) };
  },

  async save(draft: OnboardingDraft): Promise<OnboardingResponse> {
    if (!isLocalDemoMode) return invoke<OnboardingResponse>('save', draft);
    const safeDraft = { ...draft, bookingEnabled: false };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safeDraft));
    return { draft: safeDraft, readiness: evaluateReadiness(safeDraft) };
  },

  async activate(draft: OnboardingDraft): Promise<OnboardingResponse> {
    if (!isLocalDemoMode) return invoke<OnboardingResponse>('activate', draft);
    const readiness = evaluateReadiness(draft);
    if (!readiness.ready) throw new Error(readiness.blockers[0]?.message || 'Setup is not ready.');
    const activated = { ...draft, bookingEnabled: true };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(activated));
    return { draft: activated, readiness };
  },
};
