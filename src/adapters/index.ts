import claude from './claude';
import chatgpt from './chatgpt';
import cursor from './cursor';
import magnific from './magnific';
import midjourney from './midjourney';
import elevenlabs from './elevenlabs';
import googleFlow from './googleFlow';
import type { Adapter } from './shared';
import type { Preferences, ProviderId } from '../types/quota';
export const adapters: Adapter[] = [claude, chatgpt, cursor, magnific, midjourney, elevenlabs, googleFlow];
export const adapterById = Object.fromEntries(adapters.map(a => [a.id, a])) as Record<ProviderId, Adapter>;
export function defaults(): Preferences {
  return { providers: Object.fromEntries(adapters.map(a => [a.id, { enabled: ['claude', 'chatgpt', 'magnific', 'google_flow'].includes(a.id), endpoint: a.endpoint }])) as Preferences['providers'], syncMinutes: 15, locked: false, alerts: { reset: true, low: true, expiry: true, session: true, threshold: 15 } };
}
export function withCurrentDefaults(saved: Partial<Preferences> = {}): Preferences {
  const base = defaults();
  const providers = Object.fromEntries(adapters.map(a => [a.id, { ...base.providers[a.id], ...saved.providers?.[a.id] }])) as Preferences['providers'];
  // Earlier versions shipped ChatGPT and Flow with empty endpoints. Give saved
  // configurations the built-in route while preserving manual windows and metadata.
  if (!providers.chatgpt.endpoint.trim()) providers.chatgpt.endpoint = adapterById.chatgpt.endpoint;
  if (!providers.google_flow.endpoint.trim()) providers.google_flow.endpoint = adapterById.google_flow.endpoint;
  return { ...base, ...saved, providers, alerts: { ...base.alerts, ...saved.alerts } };
}
