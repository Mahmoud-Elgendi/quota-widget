import { adapters, adapterById, defaults, withCurrentDefaults } from '../src/adapters';
import type { ProviderConfig, ProviderId, ProviderQuota, Snapshot } from '../src/types/quota';
export interface ExtensionState extends Snapshot { errors: Partial<Record<ProviderId, string>>; notifications: boolean }
export function freshState(): ExtensionState {
  const preferences = defaults();
  for (const id of Object.keys(preferences.providers) as ProviderId[]) preferences.providers[id].enabled = false;
  return { preferences, quotas: {}, errors: {}, notifications: false };
}
export function provider(value: unknown): ProviderId {
  if (typeof value !== 'string' || !adapters.some(a => a.id === value)) throw new Error('Unknown provider.');
  return value as ProviderId;
}
export function permission(id: ProviderId) { return id === 'elevenlabs' ? 'https://api.elevenlabs.io/*' : `${new URL(adapterById[id].target).origin}/*`; }
export function endpointFor(id: ProviderId, endpoint: string) {
  if (id === 'elevenlabs') return adapterById[id].endpoint;
  if (!endpoint.trim()) throw new Error('Choose manual tracking, or configure an authenticated JSON endpoint.');
  const target = new URL(adapterById[id].target); const url = new URL(endpoint, target);
  if (url.origin !== target.origin || url.protocol !== 'https:' || url.username || url.password) throw new Error('The endpoint must stay on this provider’s HTTPS origin.');
  return url.href;
}
const date = (v: unknown) => typeof v === 'string' && v.length < 80 && Number.isFinite(Date.parse(v));
export function validateConfig(id: ProviderId, raw: unknown): ProviderConfig {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid provider settings.');
  const c = raw as ProviderConfig;
  if (typeof c.enabled !== 'boolean' || typeof c.endpoint !== 'string' || c.endpoint.length > 2048) throw new Error('Invalid provider settings.');
  if (c.endpoint.trim()) endpointFor(id, c.endpoint);
  if (c.renewsAt && !date(c.renewsAt)) throw new Error('Enter a valid renewal date.');
  if (c.resetBank && (!Number.isSafeInteger(c.resetBank.count) || c.resetBank.count < 0 || !date(c.resetBank.expiresAt))) throw new Error('Enter a valid reset bank and expiry date.');
  if (c.manualWindows && (!Array.isArray(c.manualWindows) || c.manualWindows.length > 2 || c.manualWindows.some(w => !w || typeof w.label !== 'string' || !w.label.trim() || w.label.length > 60 || !['percent', 'credits', 'count'].includes(w.unit) || !Number.isFinite(w.remaining) || w.remaining < 0 || !Number.isFinite(w.total) || w.total <= 0 || w.remaining > w.total || (w.unit === 'percent' && w.total !== 100) || (w.resetsAt && !date(w.resetsAt))))) throw new Error('Each manual window needs a label, a positive total, and remaining quota between zero and total. Percent totals must be 100.');
  return { enabled: c.enabled, endpoint: c.endpoint, renewsAt: c.renewsAt, resetBank: c.resetBank, manualWindows: c.manualWindows?.map((w, i) => ({ id: `manual-${i}`, label: w.label.trim(), remaining: w.remaining, total: w.total, unit: w.unit, resetsAt: w.resetsAt })) };
}
export function hydrate(raw?: ExtensionState): ExtensionState {
  if (!raw) return freshState();
  return { ...freshState(), ...raw, preferences: withCurrentDefaults(raw.preferences) };
}
export function displayQuota(state: ExtensionState, id: ProviderId): ProviderQuota {
  const c = state.preferences.providers[id]; const cached = state.quotas[id];
  return { ...cached, id, name: adapterById[id].name, enabled: c.enabled, authMode: c.manualWindows?.length ? 'manual' : id === 'elevenlabs' ? 'api_key' : 'webview', status: c.manualWindows?.length ? 'connected' : cached?.status ?? 'unconfigured', windows: c.manualWindows?.length ? c.manualWindows : cached?.windows ?? [], renewsAt: c.renewsAt, resetBank: c.resetBank };
}
