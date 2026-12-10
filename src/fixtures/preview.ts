import { adapterById } from '../adapters';
import { normalized } from '../adapters/shared';
import type { ProviderId, ProviderQuota } from '../types/quota';
import { fixtures } from './samples';

// Presentation-only values. Never persisted or passed to the notification engine.
export function previewQuotas(now: number): ProviderQuota[] {
  const at = (hours: number) => new Date(now + hours * 3600_000).toISOString();
  const samples = fixtures(now);
  const order: ProviderId[] = ['claude', 'chatgpt', 'magnific', 'google_flow', 'cursor', 'midjourney', 'elevenlabs'];
  return order.map(id => {
    const q = normalized(adapterById[id], samples[id]);
    if (id === 'claude') { q.windows[1].remaining = 83; q.windows[1].resetsAt = at(168); q.resetBank = { count: 1, expiresAt: at(24), highlight: true }; }
    if (id === 'chatgpt') {
      q.windows = [{ id: 'short', label: 'Codex · 5 hours', remaining: 0, total: 100, unit: 'percent', fallbackSubtext: 'Limit reached' }, { id: 'weekly', label: 'Codex · Weekly', remaining: 61, total: 100, unit: 'percent', resetsAt: at(144) }];
      q.resetBank = { count: 1, expiresAt: at(384) };
    }
    if (id === 'magnific') { q.windows = [{ id: 'credits', label: 'Credits', remaining: 197227, total: 280000, unit: 'credits' }]; q.renewsAt = '2027-06-05T12:00:00Z'; }
    if (id === 'google_flow') q.windows = [{ id: 'credits', label: 'AI credits', remaining: 1050, total: 0, unit: 'credits', fallbackSubtext: 'Credit balance · plan total not reported' }];
    return q;
  });
}
