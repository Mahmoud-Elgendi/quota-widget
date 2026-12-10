import { describe, expect, it } from 'vitest';
import { displayQuota, endpointFor, freshState, hydrate, permission, provider, validateConfig } from './model';
import { safeFlowMessage } from './flowValidation';
import manifest from './manifest.json';
describe('extension provider boundary', () => {
  it('starts without connected providers or invented quota', () => {
    const state = freshState(); expect(Object.values(state.preferences.providers).every(c => !c.enabled)).toBe(true);
    expect(displayQuota(state, 'claude')).toMatchObject({ status: 'unconfigured', windows: [] });
    expect(state.notifications).toBe(false);
  });
  it('allows only known providers and exact provider origins', () => {
    expect(provider('claude')).toBe('claude'); expect(() => provider('__proto__')).toThrow();
    expect(endpointFor('claude', '/api/usage')).toBe('https://claude.ai/api/usage');
    for (const url of ['https://evil.example/api', '//evil.example/api', 'http://claude.ai/api', 'https://user:secret@claude.ai/api']) expect(() => endpointFor('claude', url)).toThrow();
    expect(endpointFor('elevenlabs', 'https://evil.example')).toBe('https://api.elevenlabs.io/v1/user/subscription');
    expect(permission('elevenlabs')).toBe('https://api.elevenlabs.io/*');
  });
  it('validates manual windows and strips unknown credential fields', () => {
    const config = { enabled: true, endpoint: '', apiKey: 'must-not-save', manualWindows: [{ id: 'm', label: 'Weekly', remaining: 70, total: 100, unit: 'percent' }] };
    const saved = validateConfig('claude', config);
    expect(saved).not.toHaveProperty('apiKey'); expect(saved.manualWindows![0].id).toBe('manual-0');
    for (const patch of [{ remaining: -1 }, { total: 0 }, { remaining: 101 }, { total: 200 }, { remaining: NaN }, { resetsAt: 'not-a-date' }]) expect(() => validateConfig('claude', { ...config, manualWindows: [{ ...config.manualWindows[0], ...patch }] })).toThrow();
  });
  it('rejects invalid reset banks and more than two manual windows', () => {
    expect(() => validateConfig('claude', { enabled: true, endpoint: '', resetBank: { count: 1, expiresAt: '' } })).toThrow();
    expect(() => validateConfig('claude', { enabled: true, endpoint: '', manualWindows: Array(3).fill({ label: 'x', total: 100, remaining: 50, unit: 'percent' }) })).toThrow();
  });
  it('retains manual metadata across migrations and respects disabled settings', () => {
    const state = freshState(); state.preferences.providers.google_flow.endpoint = ''; state.preferences.providers.google_flow.renewsAt = '2027-01-01T12:00:00Z';
    const updated = hydrate(state); expect(updated.preferences.providers.google_flow.endpoint).toBe('/__quota/flow-credits'); expect(updated.preferences.providers.google_flow.renewsAt).toBe('2027-01-01T12:00:00Z');
    state.quotas.claude = { id: 'claude', name: 'Claude', authMode: 'webview', enabled: true, status: 'error', windows: [] };
    state.preferences.providers.claude.manualWindows = [{ id: 'manual-0', label: 'Weekly', total: 100, remaining: 30, unit: 'percent' }];
    expect(displayQuota(state, 'claude')).toMatchObject({ enabled: false, authMode: 'manual', status: 'connected', windows: [{ remaining: 30 }] });
  });
  it('requests no all-sites, cookies, history, or external messaging access', () => {
    expect(manifest.permissions).toEqual(['storage', 'scripting', 'alarms']);
    expect(manifest.optional_permissions).toEqual(['notifications']);
    expect(manifest.optional_host_permissions).not.toContain('<all_urls>');
    expect(manifest).not.toHaveProperty('externally_connectable');
  });
});
describe('Flow content bridge', () => {
  it('passes only a valid balance and strips extra page data', () => {
    expect(safeFlowMessage({ source: 'quota-flow-observer', result: { data: JSON.stringify({ remainingCredits: 0, token: 'never-forward' }) } })).toEqual({ data: { remainingCredits: 0 } });
    expect(safeFlowMessage({ source: 'quota-flow-observer', result: { error: 'x'.repeat(400) } })!.error).toHaveLength(300);
  });
  for (const payload of [-1, '50', null, {}, 1.5]) it(`rejects malformed credit value ${JSON.stringify(payload)}`, () => {
    expect(safeFlowMessage({ source: 'quota-flow-observer', result: { data: JSON.stringify({ remainingCredits: payload }) } })).toBeUndefined();
  });
  it('rejects unrelated messages and oversized data', () => {
    expect(safeFlowMessage({ source: 'other', result: { data: '{"remainingCredits":10}' } })).toBeUndefined();
    expect(safeFlowMessage({ source: 'quota-flow-observer', result: { data: 'x'.repeat(513) } })).toBeUndefined();
  });
});
