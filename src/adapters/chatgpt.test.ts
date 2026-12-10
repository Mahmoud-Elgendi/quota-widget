import { describe, expect, it } from 'vitest';
import chatgpt from './chatgpt';
import { normalized } from './shared';
import { defaults, withCurrentDefaults } from './index';

describe('ChatGPT subscription quota', () => {
  it('provides an automatic endpoint for a saved subscription sign-in', () => {
    expect(chatgpt.endpoint).toBe('/backend-api/wham/usage');
  });
  it('normalizes server-reported Codex windows without inventing chat message limits', () => {
    const q = normalized(chatgpt, { plan_type: 'plus', rate_limit: { primary_window: { used_percent: 29, limit_window_seconds: 18000, reset_at: 1800000000 }, secondary_window: { used_percent: 39, limit_window_seconds: 604800, reset_at: 1800500000 } } });
    expect(q.windows.map(w => w.remaining)).toEqual([71, 61]);
    expect(q.windows.map(w => w.label)).toEqual(['Codex · 5 hours', 'Codex · Weekly']);
    expect(q.windows[0].resetsAt).toBe(new Date(1800000000 * 1000).toISOString());
  });
  it('omits windows that the server does not expose', () => {
    const q = normalized(chatgpt, { rate_limit: { primary_window: null, secondary_window: { used_percent: 0, limit_window_seconds: 604800 } } });
    expect(q.windows).toHaveLength(1); expect(q.windows[0].remaining).toBe(100);
    expect(() => normalized(chatgpt, { rate_limit: { allowed: true } })).toThrow();
  });
  it('upgrades the old blank endpoint and preserves provider metadata and manual tracking', () => {
    const saved = defaults();
    saved.providers.chatgpt = { enabled: true, endpoint: '', renewsAt: '2027-06-05T12:00:00Z', manualWindows: [{ id: 'custom', label: 'Images', remaining: 10, total: 50, unit: 'count' }] };
    const updated = withCurrentDefaults(saved);
    expect(updated.providers.chatgpt.endpoint).toBe(chatgpt.endpoint);
    expect(updated.providers.chatgpt.manualWindows).toEqual(saved.providers.chatgpt.manualWindows);
    expect(updated.providers.chatgpt.renewsAt).toBe(saved.providers.chatgpt.renewsAt);
    expect(saved.providers.chatgpt.endpoint).toBe('');
  });
  it('preserves a user-configured endpoint and rejects invalid percentages', () => {
    const saved = defaults(); saved.providers.chatgpt.endpoint = '/backend-api/custom-usage';
    expect(withCurrentDefaults(saved).providers.chatgpt.endpoint).toBe('/backend-api/custom-usage');
    expect(() => normalized(chatgpt, { rate_limit: { primary_window: { used_percent: 'unknown' } } })).toThrow();
  });
});
