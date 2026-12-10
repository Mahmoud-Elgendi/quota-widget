import { describe, expect, it } from 'vitest';
import { defaults } from '../adapters';
import type { ProviderQuota } from '../types/quota';
import { notificationRules } from './notificationRules';
const now = Date.UTC(2026, 11, 10);
const cycle = new Date(now + 3600_000).toISOString();
const rules = defaults().alerts;
function q(remaining: number, resetsAt = cycle): ProviderQuota { return { id: 'claude', name: 'Claude', enabled: true, authMode: 'webview', status: 'connected', windows: [{ id: 'five_hour', label: '5 hours', remaining, total: 100, unit: 'percent', resetsAt }] }; }
describe('notification transitions and persistent keys', () => {
  it('alerts only when crossing a low threshold', () => { expect(notificationRules(q(16), q(15), rules, now)).toHaveLength(1); expect(notificationRules(q(15), q(14), rules, now)).toHaveLength(0); });
  it('alerts on a confirmed exhausted-to-available transition', () => { expect(notificationRules(q(0), q(100), rules, now)[0].key).toContain('reset'); expect(notificationRules(q(100), q(100), rules, now)).toHaveLength(0); });
  it('gives repeated observations the same dedup key and new cycles new keys', () => {
    const first = notificationRules(q(20), q(10), rules, now)[0];
    expect(notificationRules(q(20), q(10), rules, now)[0].key).toBe(first.key);
    expect(notificationRules(q(20), q(10, '2026-12-12T00:00:00Z'), rules, now)[0].key).not.toBe(first.key);
    const persisted = new Set<string>();
    expect([first, first].filter(alert => { if (persisted.has(alert.key)) return false; persisted.add(alert.key); return true; })).toHaveLength(1);
  });
  it('does not treat error or session expiry as a reset', () => { expect(notificationRules(q(0), { ...q(100), status: 'error' }, rules, now)).toHaveLength(0); });
  it('alerts on session expiry once per episode', () => {
    const old = { ...q(50), lastSyncedAt: '2026-12-09T00:00:00Z' };
    const expired: ProviderQuota = { ...old, status: 'expired' };
    expect(notificationRules(old, expired, rules, now)).toHaveLength(1);
    expect(notificationRules(expired, expired, rules, now)).toHaveLength(0);
  });
  it('detects metadata expiry without a network refresh and honors all toggles', () => {
    const next = { ...q(50), renewsAt: cycle, resetBank: { count: 1, expiresAt: cycle } };
    expect(notificationRules(next, next, rules, now)).toHaveLength(2);
    expect(notificationRules(q(100), { ...next, windows: q(0).windows }, { ...rules, low: false, reset: false, expiry: false, session: false }, now)).toHaveLength(0);
  });
  it('never warns about a bank with no remaining resets', () => { const next = { ...q(50), resetBank: { count: 0, expiresAt: cycle } }; expect(notificationRules(next, next, rules, now)).toHaveLength(0); });
});
